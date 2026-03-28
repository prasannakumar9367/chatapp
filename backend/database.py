import mysql.connector
import os
from dotenv import load_dotenv

load_dotenv()

conn = mysql.connector.connect(
    host=os.getenv("DB_HOST"),
    user=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    database=os.getenv("DB_NAME")
)

cursor = conn.cursor()

def save_chat(user_msg, bot_reply):
    query = "INSERT INTO messages (user_msg, bot_reply) VALUES (%s, %s)"
    cursor.execute(query, (user_msg, bot_reply))
    conn.commit()