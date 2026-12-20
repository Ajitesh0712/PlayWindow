# Sourced by deploy.sh / destroy.sh. Finds or installs the AWS CLI and AWS SAM CLI
# into ./.tools (a local Python venv, no sudo needed).
TOOLS_DIR="$ROOT/.tools"
if command -v aws >/dev/null 2>&1; then AWS=$(command -v aws); else AWS="$TOOLS_DIR/bin/aws"; fi
if command -v sam >/dev/null 2>&1; then SAM=$(command -v sam); else SAM="$TOOLS_DIR/bin/sam"; fi
if [[ ! -x "$AWS" || ! -x "$SAM" ]]; then
  echo "==> Installing AWS CLI / AWS SAM CLI into .tools (one-time)"
  [[ -d "$TOOLS_DIR" ]] || python3 -m venv "$TOOLS_DIR"
  "$TOOLS_DIR/bin/pip" install --quiet --upgrade pip
  [[ -x "$AWS" ]] || "$TOOLS_DIR/bin/pip" install --quiet awscli
  [[ -x "$SAM" ]] || "$TOOLS_DIR/bin/pip" install --quiet aws-sam-cli
fi
export SAM_CLI_TELEMETRY=0
