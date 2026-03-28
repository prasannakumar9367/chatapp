import React, { useEffect, useState } from "react";
import Chat from "./chat";
import Login from "./Login";

const STORAGE_EMAIL = "chatUserEmail";
const STORAGE_NAME = "chatUserName";

function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    const email = localStorage.getItem(STORAGE_EMAIL);
    const displayName = localStorage.getItem(STORAGE_NAME);
    if (email && displayName) {
      setSession({ email, displayName });
    }
  }, []);

  const handleLogin = ({ email, displayName }) => {
    localStorage.setItem(STORAGE_EMAIL, email);
    localStorage.setItem(STORAGE_NAME, displayName);
    setSession({ email, displayName });
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_EMAIL);
    localStorage.removeItem(STORAGE_NAME);
    setSession(null);
  };

  return (
    <>
      {!session ? (
        <Login onLogin={handleLogin} />
      ) : (
        <Chat
          username={session.email}
          displayName={session.displayName}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}

export default App;
