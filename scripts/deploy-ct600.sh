#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
SSH_KEY="${LETGOLIST_DEPLOY_KEY:-$HOME/.ssh/letgolist_deploy_key}"
TARGET="${LETGOLIST_DEPLOY_TARGET:-letgolist@letgo.AlHaLaN}"
REMOTE_DIR="/opt/letgolist"
SSH_CMD="ssh -i $SSH_KEY -o StrictHostKeyChecking=accept-new"

echo "[1/4] Building fresh admin/index.html and dist/l/..."
node bin/letgo.js build >/dev/null

echo "[2/4] Syncing application & inventory to $TARGET:$REMOTE_DIR..."
$SSH_CMD "$TARGET" "mkdir -p $REMOTE_DIR/dist"
COPYFILE_DISABLE=1 tar -cf - bin src config data admin Sales package.json dist/l | $SSH_CMD "$TARGET" "tar -xf - -C $REMOTE_DIR"

echo "[3/4] Configuring Nginx (:80 -> 127.0.0.1:4173) and letgolist.service..."
$SSH_CMD "$TARGET" "sudo /usr/local/sbin/letgolist-appctl nginx-site-put letgolist" < deploy/letgolist.nginx.conf
$SSH_CMD "$TARGET" "sudo /usr/local/sbin/letgolist-appctl nginx-site-disable default || true"
$SSH_CMD "$TARGET" "sudo /usr/local/sbin/letgolist-appctl nginx-site-enable letgolist"
$SSH_CMD "$TARGET" "sudo /usr/local/sbin/letgolist-appctl systemd-unit-put letgolist.service" < deploy/letgolist.service
$SSH_CMD "$TARGET" "sudo /usr/bin/systemctl enable letgolist && sudo /usr/bin/systemctl restart letgolist && sudo /usr/bin/systemctl restart nginx"

echo "[4/4] Verifying http://letgo.AlHaLaN/..."
sleep 2
node -e "
(async () => {
  const health = await fetch('http://letgo.AlHaLaN/health');
  if (!health.ok) throw new Error('health failed: ' + health.status);
  console.log(await health.text());
  const login = await fetch('http://letgo.AlHaLaN/login');
  if (!login.ok) throw new Error('login failed: ' + login.status);
  console.log('GET http://letgo.AlHaLaN/login -> 200 OK');
  const api = await fetch('http://letgo.AlHaLaN/api/items');
  console.log('GET http://letgo.AlHaLaN/api/items (unauth) -> HTTP ' + api.status);
  if (api.status !== 401) throw new Error('expected 401, got ' + api.status);
  console.log('Deploy complete: http://letgo.AlHaLaN');
})();
"
