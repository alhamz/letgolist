/**
 * letgolist - Standalone Login, First-Run Admin Bootstrap & Invite Redemption Page
 */

export function renderLoginPage({ hasUsers, inviteToken = '' } = {}) {
  const escapedInvite = String(inviteToken).replace(/["'<>]/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>letgolist — Sign In</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a; color: #f8fafc; min-height: 100vh;
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .card {
      width: 100%; max-width: 420px; background: #1e293b; border: 1px solid #334155;
      border-radius: 14px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,.45);
    }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p.sub { margin: 0 0 22px; color: #94a3b8; font-size: 13px; line-height: 1.45; }
    label { display: block; font-size: 12px; font-weight: 600; color: #cbd5e1; margin: 12px 0 6px; }
    input {
      width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569;
      background: #0f172a; color: #f8fafc; font-size: 14px;
    }
    input:focus { outline: 2px solid #38bdf8; border-color: transparent; }
    button {
      width: 100%; margin-top: 18px; padding: 11px 14px; border: 0; border-radius: 8px;
      background: #0284c7; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer;
    }
    button:hover { background: #0369a1; }
    .tabs { display: flex; gap: 8px; margin-bottom: 14px; }
    .tab {
      flex: 1; padding: 8px; border-radius: 8px; background: #0f172a; border: 1px solid #334155;
      color: #94a3b8; font-size: 12px; font-weight: 600; text-align: center; cursor: pointer;
    }
    .tab.active { background: #0284c7; color: #fff; border-color: #0284c7; }
    .msg { margin-top: 14px; font-size: 13px; min-height: 18px; color: #f87171; }
    .msg.ok { color: #4ade80; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="card">
    <h1>letgolist Operator Portal</h1>
    <p class="sub" id="subtitle">${hasUsers
      ? 'Sign in with your homelab account or redeem an Admin invite token.'
      : 'First-run setup: create the initial Admin account for this portal.'}</p>

    <div class="tabs ${hasUsers ? '' : 'hidden'}" id="tabs">
      <div class="tab ${escapedInvite ? '' : 'active'}" data-mode="login">Sign In</div>
      <div class="tab ${escapedInvite ? 'active' : ''}" data-mode="invite">Redeem Invite</div>
    </div>

    <form id="auth-form">
      <div id="invite-wrap" class="${escapedInvite ? '' : 'hidden'}">
        <label for="invite-token">Invite Token</label>
        <input id="invite-token" type="text" value="${escapedInvite}" placeholder="Paste invite token" autocomplete="off" />
      </div>

      <label for="username">Username</label>
      <input id="username" type="text" required placeholder="e.g. alhamz" autocomplete="username" />

      <div id="display-wrap" class="${hasUsers && !escapedInvite ? 'hidden' : ''}">
        <label for="display-name">Display Name (optional)</label>
        <input id="display-name" type="text" placeholder="e.g. Ali" />
      </div>

      <label for="password">Password (min 8 chars)</label>
      <input id="password" type="password" required minlength="8" autocomplete="current-password" />

      <button type="submit" id="submit-btn">${hasUsers ? (escapedInvite ? 'Create Account & Sign In' : 'Sign In') : 'Initialize Admin Account'}</button>
      <div class="msg" id="msg"></div>
    </form>
  </div>

  <script>
    const hasUsers = ${JSON.stringify(Boolean(hasUsers))};
    let mode = !hasUsers ? 'bootstrap' : (${JSON.stringify(Boolean(escapedInvite))} ? 'invite' : 'login');

    const tabs = document.querySelectorAll('.tab');
    const inviteWrap = document.getElementById('invite-wrap');
    const displayWrap = document.getElementById('display-wrap');
    const submitBtn = document.getElementById('submit-btn');
    const msgEl = document.getElementById('msg');

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        mode = tab.dataset.mode;
        tabs.forEach(t => t.classList.toggle('active', t === tab));
        inviteWrap.classList.toggle('hidden', mode !== 'invite');
        displayWrap.classList.toggle('hidden', mode !== 'invite');
        submitBtn.textContent = mode === 'invite' ? 'Create Account & Sign In' : 'Sign In';
        msgEl.textContent = '';
      });
    });

    document.getElementById('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      msgEl.className = 'msg';
      msgEl.textContent = 'Authenticating...';

      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;
      const displayName = document.getElementById('display-name').value.trim();
      const token = document.getElementById('invite-token').value.trim();

      let endpoint = '/api/auth/login';
      let payload = { username, password };
      if (mode === 'bootstrap') {
        endpoint = '/api/auth/bootstrap';
        payload = { username, password, displayName };
      } else if (mode === 'invite') {
        endpoint = '/api/auth/accept-invite';
        payload = { token, username, password, displayName };
      }

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          msgEl.textContent = data.error || 'Authentication failed';
          return;
        }
        msgEl.className = 'msg ok';
        msgEl.textContent = 'Success! Redirecting...';
        window.location.href = '/';
      } catch (err) {
        msgEl.textContent = err.message || 'Network error';
      }
    });
  </script>
</body>
</html>`;
}
