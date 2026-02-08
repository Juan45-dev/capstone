const API_BASE = window.location.origin.replace(/\/admin$/, '');

const authSection = document.getElementById('auth-section');
const dashboard = document.getElementById('dashboard');
const authError = document.getElementById('auth-error');
const loginBtn = document.getElementById('login-btn');
const refreshBtn = document.getElementById('refresh-btn');
const logoutBtn = document.getElementById('logout-btn');

const usersContainer = document.getElementById('users');
const fieldsContainer = document.getElementById('fields');
const scansContainer = document.getElementById('scans');

const getToken = () => localStorage.getItem('pineSightAdminToken');
const setToken = (token) => localStorage.setItem('pineSightAdminToken', token);
const clearToken = () => localStorage.removeItem('pineSightAdminToken');

const authFetch = async (path, options = {}) => {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
};

const renderTable = (container, headers, rows) => {
  if (!rows.length) {
    container.innerHTML = '<p class="muted">No data yet.</p>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headers.forEach((label) => {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    row.forEach((value) => {
      const td = document.createElement('td');
      td.textContent = value ?? '';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  container.innerHTML = '';
  container.appendChild(table);
};

const loadDashboard = async () => {
  const [users, fields, scans] = await Promise.all([
    authFetch('/api/admin/users'),
    authFetch('/api/fields?all=true'),
    authFetch('/api/scans?all=true'),
  ]);

  renderTable(
    usersContainer,
    ['Name', 'Email', 'Role', 'Created'],
    users.map((user) => [
      user.name,
      user.email,
      user.role,
      new Date(user.createdAt).toLocaleString(),
    ])
  );

  renderTable(
    fieldsContainer,
    ['Name', 'Owner', 'Latitude', 'Longitude', 'Radius (m)'],
    fields.map((field) => [
      field.name,
      field.owner,
      field.center?.latitude?.toFixed?.(4),
      field.center?.longitude?.toFixed?.(4),
      field.radiusMeters,
    ])
  );

  renderTable(
    scansContainer,
    ['Owner', 'Detections', 'Latitude', 'Longitude', 'Created'],
    scans.map((scan) => [
      scan.owner,
      scan.detections?.length ?? 0,
      scan.location?.latitude?.toFixed?.(4),
      scan.location?.longitude?.toFixed?.(4),
      new Date(scan.createdAt).toLocaleString(),
    ])
  );
};

const showDashboard = async () => {
  authSection.classList.add('hidden');
  dashboard.classList.remove('hidden');
  await loadDashboard();
};

loginBtn.addEventListener('click', async () => {
  authError.textContent = '';
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  try {
    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Login failed');
    }
    setToken(data.token);
    await showDashboard();
  } catch (error) {
    authError.textContent = error.message;
  }
});

refreshBtn.addEventListener('click', async () => {
  await loadDashboard();
});

logoutBtn.addEventListener('click', () => {
  clearToken();
  dashboard.classList.add('hidden');
  authSection.classList.remove('hidden');
});

if (getToken()) {
  showDashboard().catch(() => {
    clearToken();
  });
}
