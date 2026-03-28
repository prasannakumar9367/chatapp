import React from "react";

function formatLastSeen(ts) {
  if (ts == null || ts === undefined) return "";
  const d = new Date(ts * 1000);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return "last seen just now";
  if (diffSec < 3600) return `last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `last seen ${d.toLocaleString()}`;
}

function Sidebar({
  users,
  selectedUser,
  setSelectedUser,
  currentUserEmail,
  currentDisplayName,
  onLogout,
}) {
  const others = (users || []).filter((u) => {
    const email = typeof u === "string" ? u : u.email;
    return email !== currentUserEmail;
  });

  return (
    <div style={styles.sidebar}>
      <div style={styles.header}>
        <h3 style={{ margin: 0 }}>Chats</h3>
        <p style={{ margin: "6px 0 0", fontSize: "12px", opacity: 0.95 }}>
          You: <strong>{currentDisplayName || currentUserEmail}</strong>
        </p>
        <p style={{ margin: "2px 0 0", fontSize: "11px", opacity: 0.8 }}>
          {currentUserEmail}
        </p>
        {onLogout ? (
          <button type="button" style={styles.logout} onClick={onLogout}>
            Log out
          </button>
        ) : null}
      </div>

      <div style={styles.userList}>
        {others.length === 0 ? (
          <p style={styles.empty}>
            No one else has joined yet. Open another browser or incognito and sign in with a
            different email.
          </p>
        ) : (
          others.map((raw) => {
            const u =
              typeof raw === "string"
                ? {
                    email: raw,
                    display_name: raw,
                    online: false,
                    last_seen: null,
                  }
                : raw;
            const online = Boolean(u.online);
            const sub = online ? "Online" : formatLastSeen(u.last_seen);
            const title = u.display_name || u.email.split("@")[0];
            return (
              <div
                key={u.email}
                onClick={() => setSelectedUser(u.email)}
                style={{
                  ...styles.userItem,
                  backgroundColor:
                    selectedUser === u.email ? "#e2e8f0" : "transparent",
                }}
              >
                <div style={styles.avatarWrap}>
                  <div style={styles.avatar} />
                  <span
                    style={{
                      ...styles.dot,
                      backgroundColor: online ? "#22c55e" : "#94a3b8",
                    }}
                    title={online ? "Online" : "Offline"}
                  />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={styles.username}>{title}</div>
                  <div style={styles.emailLine}>{u.email}</div>
                  <div
                    style={{
                      ...styles.status,
                      color: online ? "#15803d" : "#64748b",
                    }}
                  >
                    {sub}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

const styles = {
  sidebar: {
    width: "280px",
    minWidth: "260px",
    height: "100vh",
    backgroundColor: "#f1f5f9",
    borderRight: "1px solid #cbd5e1",
    display: "flex",
    flexDirection: "column",
  },
  header: {
    padding: "16px",
    backgroundColor: "#4f46e5",
    color: "white",
    borderRadius: "0 0 12px 0",
    position: "relative",
  },
  logout: {
    marginTop: "10px",
    padding: "6px 12px",
    fontSize: "12px",
    borderRadius: "8px",
    border: "1px solid rgba(255,255,255,0.5)",
    background: "rgba(255,255,255,0.15)",
    color: "white",
    cursor: "pointer",
  },
  userList: {
    flex: 1,
    overflowY: "auto",
  },
  empty: {
    padding: "16px",
    fontSize: "13px",
    color: "#64748b",
    lineHeight: 1.4,
  },
  userItem: {
    display: "flex",
    alignItems: "center",
    padding: "12px 14px",
    cursor: "pointer",
    borderBottom: "1px solid #e2e8f0",
  },
  avatarWrap: {
    position: "relative",
    marginRight: "12px",
  },
  avatar: {
    width: "44px",
    height: "44px",
    borderRadius: "50%",
    backgroundColor: "#cbd5e1",
  },
  dot: {
    position: "absolute",
    bottom: "2px",
    right: "0",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    border: "2px solid #f1f5f9",
  },
  username: {
    fontWeight: 600,
    fontSize: "14px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  emailLine: {
    fontSize: "11px",
    color: "#94a3b8",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  status: {
    fontSize: "12px",
    marginTop: "2px",
  },
};

export default Sidebar;
