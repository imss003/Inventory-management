import React, { useEffect, useMemo, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
} from "react-router-dom";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

type User = { id: number; username: string; role: string };
type Product = { id: number; name: string; category: string };
type SalePoint = { date: string; quantity: number };
type ForecastPayload = { actual: SalePoint[]; predicted: SalePoint[] };
type InventoryItem = {
  product: string;
  reorder_level: number;
  safety_stock: number;
  current_stock: number;
  status: "Safe" | "Warning" | "Critical";
};
type StatusStep = { label: string; state: "done" | "pending" };

const API_URL = "http://localhost:8000";

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || res.statusText);
  }
  return res.json();
}

function usePersistentUser() {
  const [user, setUser] = useState<User | null>(() => {
    const cached = localStorage.getItem("dfp-user");
    return cached ? (JSON.parse(cached) as User) : null;
  });

  const saveUser = (u: User | null) => {
    setUser(u);
    if (u) {
      localStorage.setItem("dfp-user", JSON.stringify(u));
    } else {
      localStorage.removeItem("dfp-user");
    }
  };

  return { user, setUser: saveUser };
}

function App() {
  const { user, setUser } = usePersistentUser();

  const handleLogin = async (username: string, password: string) => {
    const signedIn = await api<User>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setUser(signedIn);
  };

  const logout = () => setUser(null);

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div className="app-shell">
      <Sidebar user={user} onLogout={logout} />
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" />} />
          <Route path="/dashboard" element={<Dashboard user={user} />} />
          <Route path="/forecast" element={<ForecastPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route
            path="/admin"
            element={
              <RequireRole role="admin" user={user}>
                <AdminPanel />
              </RequireRole>
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
      </main>
    </div>
  );
}

function RequireRole({
  role,
  user,
  children,
}: {
  role: string;
  user: User;
  children: React.ReactNode;
}) {
  if (user.role !== role) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function Sidebar({ user, onLogout }: { user: User; onLogout: () => void }) {
  const location = useLocation();
  const links = useMemo(
    () => [
      { to: "/dashboard", label: "Dashboard", roles: ["admin", "store_manager", "data_analyst"] },
      { to: "/forecast", label: "Forecast", roles: ["admin", "store_manager", "data_analyst"] },
      { to: "/inventory", label: "Inventory", roles: ["admin", "store_manager"] },
      { to: "/admin", label: "Admin Panel", roles: ["admin"] },
    ],
    []
  );

  const visibleLinks = links.filter((l) => l.roles.includes(user.role));

  return (
    <aside className="sidebar">
      <div className="logo">Demand Forecasting</div>
      <div className="muted" style={{ marginBottom: 12 }}>
        Signed in as <strong>{user.username}</strong> ({user.role})
      </div>
      <nav>
        {visibleLinks.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={
              location.pathname === item.to ? "nav-item active" : "nav-item"
            }
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <button style={{ marginTop: 16, width: "100%" }} onClick={onLogout}>
        Logout
      </button>
    </aside>
  );
}

function LoginPage({ onLogin }: { onLogin: (u: string, p: string) => Promise<void> }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await onLogin(username, password);
    } catch (err) {
      setError((err as Error).message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <h1>Demand Forecasting Platform</h1>
        <p className="muted">Use seeded accounts: admin / manager / analyst</p>
        <form onSubmit={handleSubmit}>
          <label>
            Username
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              required
            />
          </label>
          <label>
            Password
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
              <button
                type="button"
                className="ghost"
                onClick={() => setShow((s) => !s)}
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </label>
          {error && <div className="pill critical">{error}</div>}
          <div className="actions">
            <span className="muted">Password is masked by default</span>
            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Login"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Dashboard({ user }: { user: User }) {
  const [status, setStatus] = useState<StatusStep[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);

  useEffect(() => {
    api<StatusStep[]>("/status").then(setStatus).catch(console.error);
    api<InventoryItem[]>("/inventory").then(setInventory).catch(console.error);
  }, []);

  const roleKpis = {
    store_manager: [
      { label: "Today's Orders", value: "182" },
      { label: "Stockouts Avoided", value: "6" },
      { label: "Fill Rate", value: "96%" },
    ],
    data_analyst: [
      { label: "Datasets Cleaned", value: "12" },
      { label: "Models Tried", value: "3" },
      { label: "On-time Forecasts", value: "100%" },
    ],
    admin: [
      { label: "Active Users", value: "3" },
      { label: "Services Healthy", value: "4/4" },
      { label: "Exports Today", value: "5" },
    ],
  } as const;

  const kpis = roleKpis[user.role as keyof typeof roleKpis] ?? [];

  return (
    <section className="page">
      <h1>Dashboard</h1>
      <p className="muted">Role-aware snapshot of key metrics.</p>

      <div className="grid two" style={{ marginTop: 16 }}>
        {kpis.map((kpi) => (
          <div className="card" key={kpi.label}>
            <div className="muted">{kpi.label}</div>
            <div style={{ fontSize: 26, fontWeight: 700 }}>{kpi.value}</div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 24 }}>
        <h3>Status Tracker</h3>
        <div className="grid two">
          {status.map((step) => (
            <div className="card status-row" key={step.label}>
              <span
                className="dot"
                style={{
                  background: step.state === "done" ? "#22c55e" : "#fbbf24",
                }}
              />
              <span>{step.label}</span>
              <span className="badge">{step.state}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 24 }}>
        <h3>Inventory At a Glance</h3>
        <div className="grid two">
          {inventory.slice(0, 2).map((item) => (
            <div className="card" key={item.product}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div>
                  <div>{item.product}</div>
                  <div className="muted">Reorder: {item.reorder_level}</div>
                </div>
                <span className={`pill ${item.status.toLowerCase()}`}>
                  {item.status}
                </span>
              </div>
              <div style={{ marginTop: 12 }}>Current: {item.current_stock}</div>
              <div>Safety: {item.safety_stock}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ForecastPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<number | undefined>();
  const [method, setMethod] = useState("Moving Avg");
  const [data, setData] = useState<ForecastPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Product[]>("/products")
      .then((res) => {
        setProducts(res);
        if (res.length > 0) {
          setSelected(res[0].id);
        }
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selected) return;
    setLoading(true);
    setError("");
    api<ForecastPayload>(`/forecast/${selected}`)
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [selected]);

  const chartData = useMemo(() => {
    if (!data) return [];
    const combined = [
      ...data.actual.map((p) => ({
        date: p.date,
        actual: p.quantity,
        predicted: null as number | null,
      })),
      ...data.predicted.map((p) => ({
        date: p.date,
        actual: null as number | null,
        predicted: p.quantity,
      })),
    ];
    return combined;
  }, [data]);

  const exportCSV = () => {
    if (!data) return;
    const rows = [
      ["date", "actual", "predicted"],
      ...data.actual.map((p, idx) => [
        p.date,
        p.quantity,
        data.predicted[idx]?.quantity ?? "",
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "forecast.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="page">
      <h1>Forecasts</h1>
      <p className="muted">
        Dummy visual forecasts — methods are illustrative only.
      </p>

      <div className="grid two" style={{ alignItems: "end" }}>
        <label>
          Product
          <select
            className="input"
            value={selected}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Forecast Method
          <select
            className="input"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option>Moving Avg</option>
            <option>Linear Regression</option>
            <option>ARIMA</option>
          </select>
        </label>
      </div>

      <div className="actions" style={{ margin: "12px 0" }}>
        <span className="muted">
          Displaying dummy outputs. Method selection is visual only.
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="ghost" onClick={exportCSV} disabled={!data}>
            Export CSV
          </button>
          <a className="ghost" href={`${API_URL}/export/pdf`} target="_blank">
            Download PDF
          </a>
        </div>
      </div>

      {error && <div className="pill critical">{error}</div>}

      <div className="chart-wrapper" style={{ height: 320 }}>
        {loading && <div className="muted">Loading chart...</div>}
        {!loading && data && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke="#9ca3af" />
              <YAxis stroke="#9ca3af" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="actual" stroke="#38bdf8" />
              <Line type="monotone" dataKey="predicted" stroke="#f97316" />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);

  useEffect(() => {
    api<InventoryItem[]>("/inventory").then(setItems).catch(console.error);
  }, []);

  return (
    <section className="page">
      <h1>Inventory Suggestions</h1>
      <p className="muted">Simple KPIs to flag risks.</p>
      <div className="grid two" style={{ marginTop: 16 }}>
        {items.map((item) => (
          <div className="card" key={item.product}>
            <div className="actions">
              <div>
                <div style={{ fontWeight: 600 }}>{item.product}</div>
                <div className="muted">Reorder level: {item.reorder_level}</div>
              </div>
              <span className={`pill ${item.status.toLowerCase()}`}>
                {item.status}
              </span>
            </div>
            <div style={{ marginTop: 10 }}>
              <div>Current Stock: {item.current_stock}</div>
              <div>Safety Stock: {item.safety_stock}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [reports, setReports] = useState<{ title: string; created: string }[]>(
    []
  );
  const [form, setForm] = useState({ username: "", password: "", role: "store_manager" });
  const [loading, setLoading] = useState(false);

  const refresh = () => {
    api<User[]>("/users").then(setUsers).catch(console.error);
    api<{ title: string; created: string }[]>("/reports")
      .then(setReports)
      .catch(console.error);
  };

  useEffect(() => {
    refresh();
  }, []);

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await api("/users", {
      method: "POST",
      body: JSON.stringify(form),
    }).catch(console.error);
    setForm({ username: "", password: "", role: "store_manager" });
    setLoading(false);
    refresh();
  };

  const removeUser = async (id: number) => {
    await api(`/users/${id}`, { method: "DELETE" }).catch(console.error);
    refresh();
  };

  const updateRole = async (id: number, role: string) => {
    await api(`/users/${id}/role`, {
      method: "PUT",
      body: JSON.stringify({ role }),
    }).catch(console.error);
    refresh();
  };

  return (
    <section className="page">
      <h1>Admin Panel</h1>
      <p className="muted">Manage users, roles, and reports.</p>

      <div className="grid two">
        <div className="card">
          <h3>Add User</h3>
          <form onSubmit={addUser}>
            <input
              className="input"
              placeholder="Username"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              required
            />
            <input
              className="input"
              placeholder="Password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
            <select
              className="input"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="admin">admin</option>
              <option value="store_manager">store_manager</option>
              <option value="data_analyst">data_analyst</option>
            </select>
            <button type="submit" disabled={loading}>
              {loading ? "Saving..." : "Add User"}
            </button>
          </form>
        </div>

        <div className="card">
          <h3>Reports</h3>
          <ul>
            {reports.map((r) => (
              <li key={r.title} style={{ marginBottom: 6 }}>
                <div>{r.title}</div>
                <div className="muted">{r.created}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Users</h3>
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Username</th>
              <th>Role</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.id}</td>
                <td>{u.username}</td>
                <td>
                  <select
                    className="input"
                    value={u.role}
                    onChange={(e) => updateRole(u.id, e.target.value)}
                  >
                    <option value="admin">admin</option>
                    <option value="store_manager">store_manager</option>
                    <option value="data_analyst">data_analyst</option>
                  </select>
                </td>
                <td>
                  <button className="ghost" onClick={() => removeUser(u.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default App;
