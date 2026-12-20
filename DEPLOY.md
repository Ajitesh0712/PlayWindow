# Deploying PlayWindow to AWS

One script deploys everything: `./deploy.sh`. It takes about 5 minutes the first time.

## What gets created (stack `playwindow`, region `ap-south-1` Mumbai)

| Service | Used for |
|---|---|
| **AWS Lambda** (Python 3.13, arm64) | The FastAPI backend and recommendation engine, via Mangum |
| **Amazon API Gateway** (HTTP API) | The `/api/*` endpoints |
| *(website)* | Served by the same Lambda behind API Gateway, on one HTTPS URL. Optional: **Amazon CloudFront + S3** with `ENABLE_CLOUDFRONT=true` |
| **Amazon DynamoDB** | Saved plans (`user_id` + `id`), pay-per-request |
| **Amazon Cognito** | Optional sign-up and sign-in (email + password) |
| **Amazon Bedrock** | Claude explanations of the calculated scores |
| **Amazon S3** | Archive of the raw datasets each recommendation used (expires after 90 days) |
| **AWS IAM** / **CloudWatch Logs** | Least-privilege Lambda role; logs kept 14 days |

Infrastructure as code: [`template.yaml`](template.yaml) (AWS SAM).

## One-time setup

1. Create an AWS account. Set a **Zero spend** budget, enable **MFA** on root, and choose region **Mumbai (ap-south-1)**.
2. **Bedrock:** open the Bedrock console in Mumbai → Model catalog → Anthropic Claude, and complete any access or use-case step it asks for.
3. **IAM:** create a user (e.g. `playwindow-deployer`) with `AdministratorAccess`, and create an **access key** for the CLI. Keep the .csv private; never commit or share it.
4. Configure credentials. If you don't have the AWS CLI, `deploy.sh` installs it into `./.tools` on first run, and you can configure with that copy:

   ```bash
   ./.tools/bin/aws configure      # or just: aws configure
   ```
   Region: `ap-south-1`. Output: `json`.

## Deploy

```bash
./deploy.sh
```

It prints the live URL at the end, e.g. `https://xxxxxxxxxx.execute-api.ap-south-1.amazonaws.com`. Run the same command again to deploy updates.

Options (environment variables):

| Variable | Default | Meaning |
|---|---|---|
| `AWS_REGION` | `ap-south-1` | Region to deploy to |
| `STACK_NAME` | `playwindow` | CloudFormation stack name |
| `BEDROCK_MODEL_ID` | `anthropic.claude-opus-5-5` | Claude model on Bedrock |
| `BEDROCK_CLIENT` | `mantle` | `runtime` switches to the legacy InvokeModel path (use `global.anthropic.claude-opus-5-5`) |
| `BEDROCK_ENABLED` | `false` | `true` turns on Claude explanations via Amazon Bedrock (billed per use; needs the Anthropic use-case form accepted in the Bedrock console) |
| `DATA_GOV_IN_API_KEY` | – | Enables live CPCB station readings |
| `ENABLE_CLOUDFRONT` | `false` | `true` hosts the site on S3 + CloudFront. **New accounts must first be verified by AWS Support**; otherwise CloudFormation fails with "Your account must be verified before you can add new CloudFront resources" |
| `CONFIRM=1` | off | Shows the CloudFormation change set and asks before applying |

## Check it works

- `https://<site>/api/health` should show `"platform": "aws-lambda"`, `"plans_backend": "dynamodb"`, `"bedrock": true` and `"cognito": true`.
- The site footer says **Running on AWS** and lists the services in use.
- Plan an activity → **Explain these results** → the label should read *AI explanation (Amazon Bedrock)*.
- Sign up, verify the emailed code, save a plan → the item appears in the DynamoDB table (console → DynamoDB → Tables → Explore items).
- Logs: CloudWatch → Log groups → `/aws/lambda/<function>`.

If Bedrock explanations fall back to rule-based, check the Lambda logs. If they say the model "does not exist" or "Operation not allowed", run
`aws bedrock get-foundation-model-availability --model-id anthropic.claude-opus-5-5`. If it shows `authorizationStatus: NOT_AUTHORIZED`, open the model in the Bedrock console and complete Anthropic's first-time use-case form or agreement. No redeploy is needed afterwards. The usual causes are model access not yet granted, or a model ID or region mismatch. Try `BEDROCK_CLIENT=runtime BEDROCK_MODEL_ID=global.anthropic.claude-opus-5-5 ./deploy.sh`.

## Cost

At demo scale this is close to free: Lambda, API Gateway, DynamoDB on-demand, S3, CloudFront and Cognito all have free tiers. Bedrock is billed per explanation, a fraction of a cent each. New accounts get up to $200 in credits.

## Remove everything

```bash
./scripts/destroy.sh
```

This empties the buckets and deletes the stack, including all saved plans and users. It asks you to type the stack name to confirm.
