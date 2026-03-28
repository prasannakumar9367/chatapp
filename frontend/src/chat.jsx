import React, { useEffect, useMemo, useRef, useState } from "react";
import EmojiPicker from "emoji-picker-react";
import Sidebar from "./Sidebar";
import styles from "./chat.module.css";
import { API_BASE, getWebSocketUrl } from "./config";

function Chat({ username, displayName, onLogout }) {
  const myEmail = useMemo(
    () => (username || "").trim().toLowerCase(),
    [username]
  );

  const wsRef = useRef(null);
  const typingTimerRef = useRef(null);

  const [message, setMessage] = useState("");
  const [chat, setChat] = useState([]);
  const [showEmoji, setShowEmoji] = useState(false);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [typingUser, setTypingUser] = useState(null);
  const selectedUserRef = useRef(null);

  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  useEffect(() => {
    fetch(`${API_BASE}/users`)
      .then((res) => res.json())
      .then((data) => setUsers(data.users || []))
      .catch(() => setUsers([]));
  }, []);

  useEffect(() => {
    if (!selectedUser) {
      setChat([]);
      return;
    }
    fetch(
      `${API_BASE}/messages?user1=${encodeURIComponent(myEmail)}&user2=${encodeURIComponent(selectedUser)}`
    )
      .then((res) => res.json())
      .then((data) => setChat(Array.isArray(data) ? data : []))
      .catch(() => setChat([]));
  }, [selectedUser, myEmail]);

  useEffect(() => {
    if (!myEmail) return;

    const ws = new WebSocket(getWebSocketUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", email: myEmail }));
    };

    ws.onmessage = (ev) => {
      let data;
      try {
        data = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (data.type === "presence") {
        setUsers(data.users || []);
        return;
      }

      if (data.type === "message") {
        const sel = selectedUserRef.current;
        const { sender, to, text } = data;
        if (
          sel &&
          ((sender === myEmail && to === sel) ||
            (sender === sel && to === myEmail))
        ) {
          setChat((prev) => [...prev, { sender, to, text }]);
        }
        return;
      }

      if (data.type === "typing" && data.to === myEmail) {
        setTypingUser(data.from);
        if (typingTimerRef.current) {
          clearTimeout(typingTimerRef.current);
        }
        typingTimerRef.current = setTimeout(() => setTypingUser(null), 2500);
      }
    };

    // Avoid clearing the active socket when React Strict Mode or a reconnect
    // replaces this instance (old socket's onclose must not wipe the new ref).
    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };

    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      ws.close();
    };
  }, [myEmail]);

  const sendMessage = () => {
    const text = message.trim();
    const to = selectedUser?.trim().toLowerCase();
    if (!text || !to || !myEmail) return;
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;

    socket.send(
      JSON.stringify({
        type: "message",
        sender: myEmail,
        to,
        text,
      })
    );
    setMessage("");
  };

  const handleEmojiClick = (emojiData) => {
    setMessage((prev) => prev + emojiData.emoji);
  };

  const labelFor = (email) => {
    const e = (email || "").toLowerCase();
    if (e === myEmail) return displayName || email;
    const u = (users || []).find((x) => x.email === e);
    return u?.display_name || email;
  };

  const peer = (users || []).find(
    (u) => u.email === selectedUser?.trim().toLowerCase()
  );
  const headerTitle = peer?.display_name || peer?.email || "Select a user";

  const headerStatus = !selectedUser
    ? "Select someone to chat"
    : peer?.online
      ? "Online"
      : peer?.last_seen != null
        ? `Offline · ${formatLastSeenLabel(peer.last_seen)}`
        : "Offline";

  const showTyping =
    selectedUser &&
    typingUser === selectedUser.trim().toLowerCase() &&
    typingUser !== myEmail;

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <Sidebar
        users={users}
        selectedUser={selectedUser}
        setSelectedUser={setSelectedUser}
        currentUserEmail={myEmail}
        currentDisplayName={displayName}
        onLogout={onLogout}
      />

      <div className={styles.container}>
        <div className={styles.header}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div className={styles.avatar} />
            <div style={{ marginLeft: "10px" }}>
              <h4 style={{ margin: 0 }}>{headerTitle}</h4>
              {selectedUser ? (
                <p
                  style={{
                    margin: "2px 0 0",
                    fontSize: "11px",
                    opacity: 0.85,
                  }}
                >
                  {selectedUser}
                </p>
              ) : null}
              <p style={{ margin: "4px 0 0", fontSize: "12px", opacity: 0.95 }}>
                {headerStatus}
              </p>
            </div>
          </div>
        </div>

        <div className={styles["chat-box"]}>
          {showTyping ? (
            <div className={styles.typingHint}>
              {labelFor(selectedUser)} is typing…
            </div>
          ) : null}
          {chat.map((msg, index) => (
            <div
              key={`${msg.sender}-${msg.text}-${index}`}
              className={styles.message}
              style={{
                alignSelf:
                  msg.sender === myEmail ? "flex-end" : "flex-start",
                backgroundColor:
                  msg.sender === myEmail ? "#DCF8C6" : "#FFFFFF",
              }}
            >
              <small style={{ fontWeight: "bold" }}>{labelFor(msg.sender)}</small>
              <div>{msg.text}</div>
            </div>
          ))}
        </div>

        <div className={styles["input-container"]}>
          <button
            type="button"
            className={styles["emoji-btn"]}
            onClick={() => setShowEmoji(!showEmoji)}
          >
            😊
          </button>

          <input
            className={styles.input}
            value={message}
            onChange={(e) => {
              const value = e.target.value;
              setMessage(value);
              const socket = wsRef.current;
              if (
                socket &&
                socket.readyState === WebSocket.OPEN &&
                selectedUser
              ) {
                socket.send(
                  JSON.stringify({
                    type: "typing",
                    from: myEmail,
                    to: selectedUser.trim().toLowerCase(),
                  })
                );
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              selectedUser
                ? "Type a message…"
                : "Pick a user from the list to start"
            }
            disabled={!selectedUser}
          />

          <button
            type="button"
            className={styles.button}
            onClick={sendMessage}
            disabled={!selectedUser}
          >
            Send
          </button>
        </div>

        {showEmoji ? (
          <div className={styles["emoji-picker"]}>
            <EmojiPicker onEmojiClick={handleEmojiClick} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function formatLastSeenLabel(ts) {
  const d = new Date(ts * 1000);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return d.toLocaleString();
}

export default Chat;
