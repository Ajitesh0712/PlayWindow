#!/usr/bin/env bash
# Deletes the PlayWindow stack and everything in it (site, plans, archived data, users).
# This cannot be undone.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
REGION=${AWS_REGION:-ap-south-1}; STACK=${STACK_NAME:-playwindow}
export AWS_REGION=$REGION AWS_DEFAULT_REGION=$REGION
source scripts/tools.sh
read -r -p "Delete stack '$STACK' in $REGION, including all saved plans and users? Type the stack name to confirm: " ans
[[ "$ans" == "$STACK" ]] || { echo "Cancelled."; exit 1; }
for key in SiteBucketName DatasetBucketName; do
  b=$("$AWS" cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$key'].OutputValue" --output text)
  [[ -n "$b" && "$b" != "None" ]] && "$AWS" s3 rm "s3://$b" --recursive
done
"$SAM" delete --stack-name "$STACK" --region "$REGION" --no-prompts
echo "Deleted."
