#!/usr/bin/env bash
# One-command deploy of PlayWindow to AWS.
#   ./deploy.sh                      deploy/update everything
# Optional env: AWS_REGION (default ap-south-1), STACK_NAME (default playwindow),
#   BEDROCK_MODEL_ID, BEDROCK_CLIENT (mantle|runtime), BEDROCK_ENABLED (true|false),
#   DATA_GOV_IN_API_KEY, ENABLE_CLOUDFRONT=true (S3 + CloudFront hosting; needs a verified account),
#   CONFIRM=1 (review the CloudFormation change set before applying)
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$(pwd)
REGION=${AWS_REGION:-ap-south-1}
STACK=${STACK_NAME:-playwindow}
export AWS_REGION=$REGION AWS_DEFAULT_REGION=$REGION

source scripts/tools.sh   # provides $AWS and $SAM

echo "==> AWS identity"
"$AWS" sts get-caller-identity --query '{Account:Account,Arn:Arn}' --output table

echo "==> Building website"
( cd frontend && npm install --silent && npm run build --silent )

echo "==> Building Lambda package (linux/arm64, Python 3.13)"
rm -rf .build/lambda && mkdir -p .build/lambda
python3 -m pip install --quiet --upgrade --no-warn-conflicts --disable-pip-version-check \
  --platform manylinux2014_aarch64 --implementation cp --python-version 3.13 --only-binary=:all: \
  --target .build/lambda -r backend/requirements-lambda.txt
cp -R backend/app backend/lambda_handler.py .build/lambda/
find .build/lambda -name '__pycache__' -type d -prune -exec rm -rf {} +
rm -rf .build/lambda/app/data
# The Lambda also serves the website (unless CloudFront hosting is enabled).
cp -R frontend/dist .build/lambda/static

echo "==> Deploying stack '$STACK' to $REGION"
PARAMS=()
[[ -n "${BEDROCK_MODEL_ID:-}" ]] && PARAMS+=("BedrockModelId=$BEDROCK_MODEL_ID")
[[ -n "${BEDROCK_CLIENT:-}" ]] && PARAMS+=("BedrockClient=$BEDROCK_CLIENT")
[[ -n "${BEDROCK_ENABLED:-}" ]] && PARAMS+=("BedrockEnabled=$BEDROCK_ENABLED")
[[ -n "${DATA_GOV_IN_API_KEY:-}" ]] && PARAMS+=("DataGovInApiKey=$DATA_GOV_IN_API_KEY")
[[ -n "${ENABLE_CLOUDFRONT:-}" ]] && PARAMS+=("EnableCloudFront=$ENABLE_CLOUDFRONT")
CONFIRM_FLAG=--no-confirm-changeset
[[ "${CONFIRM:-0}" == "1" ]] && CONFIRM_FLAG=--confirm-changeset
"$SAM" deploy --template-file template.yaml --stack-name "$STACK" --region "$REGION" \
  --resolve-s3 --capabilities CAPABILITY_IAM $CONFIRM_FLAG --no-fail-on-empty-changeset \
  ${PARAMS[@]+--parameter-overrides "${PARAMS[@]}"}

out() { "$AWS" cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
SITE_URL=$(out SiteUrl); BUCKET=$(out SiteBucketName); DIST=$(out DistributionId)

if [[ -n "$BUCKET" && "$BUCKET" != "None" ]]; then
  echo "==> Uploading website to s3://$BUCKET (CloudFront hosting)"
  "$AWS" s3 sync frontend/dist "s3://$BUCKET" --delete --exclude index.html \
    --cache-control "public,max-age=31536000,immutable"
  "$AWS" s3 cp frontend/dist/index.html "s3://$BUCKET/index.html" --cache-control "no-cache"
  "$AWS" cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query 'Invalidation.Id' --output text >/dev/null
fi

echo
echo "PlayWindow is live: $SITE_URL"
echo "Health check: $SITE_URL/api/health"
