"""
database.py
Simple SQLite database helper functions for the Plant Care Reminder app.
Designed to be clear and easy to understand for beginners.
"""

import sqlite3
from datetime import datetime, timedelta
import os

# Path to the SQLite database file inside the project folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "plants.db")

# Mapping from watering frequency label to number of days
FREQUENCY_DAYS = {
    "Daily": 1,
    "Every 2 Days": 2,
    "Weekly": 7,
}


def get_connection():
    """Create and return a connection to the SQLite database."""
    conn = sqlite3.connect(DB_PATH)
    # Return rows as dictionary-like objects (sqlite3.Row)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create the plants table if it does not already exist."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS plants (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            plant_type TEXT NOT NULL,
            image_url TEXT NOT NULL,
            date_added TEXT NOT NULL,
            watering_frequency TEXT NOT NULL,
            last_watered_date TEXT NOT NULL,
            next_watering_date TEXT NOT NULL,
            fertilizer_reminder_date TEXT,
            notes TEXT,
            is_demo INTEGER DEFAULT 0
        )
        """
    )
    conn.commit()
    conn.close()


def calculate_next_watering_date(last_watered_str, frequency):
    """
    Calculate the next watering date (YYYY-MM-DD) based on
    the last watered date and watering frequency.
    """
    days = FREQUENCY_DAYS.get(frequency, 7)
    last_date = datetime.strptime(last_watered_str, "%Y-%m-%d").date()
    next_date = last_date + timedelta(days=days)
    return next_date.strftime("%Y-%m-%d")


def row_to_dict(row):
    """Convert a sqlite3.Row object to a plain Python dictionary with status flags."""
    if row is None:
        return None

    today = datetime.now().date()
    plant = dict(row)

    next_water = datetime.strptime(plant["next_watering_date"], "%Y-%m-%d").date()
    days_until_water = (next_water - today).days

    plant["is_overdue_water"] = days_until_water < 0
    plant["needs_watering_today"] = days_until_water <= 0
    plant["days_until_water"] = days_until_water

    fert_str = plant.get("fertilizer_reminder_date")
    if fert_str:
        fert_date = datetime.strptime(fert_str, "%Y-%m-%d").date()
        days_until_fert = (fert_date - today).days
        plant["is_overdue_fertilizer"] = days_until_fert < 0
        plant["days_until_fertilizer"] = days_until_fert
    else:
        plant["is_overdue_fertilizer"] = False
        plant["days_until_fertilizer"] = None

    return plant
