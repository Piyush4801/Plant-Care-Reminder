"""
app.py
Main Flask backend for the Plant Care Reminder web application.
Provides web page rendering and JSON REST API endpoints for CRUD operations.
"""

from datetime import datetime, timedelta
import os
import uuid
from flask import Flask, jsonify, render_template, request
from werkzeug.utils import secure_filename

from database import (
    FREQUENCY_DAYS,
    calculate_next_watering_date,
    get_connection,
    init_db,
    row_to_dict,
)

app = Flask(__name__)

# Folder to store user-uploaded plant images
UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "uploads")
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "gif", "webp", "svg"}
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

DEFAULT_IMAGE = "/static/images/default-plant.svg"


def is_valid_date(date_str):
    """Return True if date_str matches YYYY-MM-DD format."""
    if not date_str:
        return False
    try:
        datetime.strptime(date_str, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def allowed_file(filename):
    """Check if uploaded filename has an allowed image extension."""
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def validate_plant_payload(data):
    """
    Validate incoming plant form data.
    Returns (cleaned_data, error_message).
    """
    if not isinstance(data, dict):
        return None, "Invalid request data."

    name = (data.get("name") or "").strip()
    plant_type = (data.get("plant_type") or "").strip()
    image_url = (data.get("image_url") or "").strip() or DEFAULT_IMAGE
    date_added = (data.get("date_added") or "").strip()
    watering_frequency = (data.get("watering_frequency") or "").strip()
    last_watered_date = (data.get("last_watered_date") or "").strip()
    fertilizer_reminder_date = (data.get("fertilizer_reminder_date") or "").strip()
    notes = (data.get("notes") or "").strip()

    if not name:
        return None, "Plant Name is required."
    if len(name) > 80:
        return None, "Plant Name must be 80 characters or fewer."
    if not plant_type:
        return None, "Plant Type is required."
    if watering_frequency not in FREQUENCY_DAYS:
        return None, "Watering Frequency must be Daily, Every 2 Days, or Weekly."
    if not is_valid_date(date_added):
        return None, "Please enter a valid Date Added."
    if not is_valid_date(last_watered_date):
        return None, "Please enter a valid Last Watered Date."
    if fertilizer_reminder_date and not is_valid_date(fertilizer_reminder_date):
        return None, "Please enter a valid Fertilizer Reminder Date."

    next_watering_date = calculate_next_watering_date(last_watered_date, watering_frequency)

    return {
        "name": name,
        "plant_type": plant_type,
        "image_url": image_url,
        "date_added": date_added,
        "watering_frequency": watering_frequency,
        "last_watered_date": last_watered_date,
        "next_watering_date": next_watering_date,
        "fertilizer_reminder_date": fertilizer_reminder_date or None,
        "notes": notes,
    }, None


# Initialize database table on startup
init_db()


@app.route("/")
def index():
    """Serve the main Plant Care Reminder web page."""
    return render_template("index.html")


@app.route("/api/plants", methods=["GET"])
def get_plants():
    """Return all plants stored in SQLite."""
    conn = get_connection()
    rows = conn.execute("SELECT * FROM plants ORDER BY date_added DESC, id DESC").fetchall()
    conn.close()
    plants = [row_to_dict(row) for row in rows]
    return jsonify({"plants": plants})


@app.route("/api/dashboard", methods=["GET"])
def get_dashboard():
    """Return real-time dashboard statistics computed from SQLite."""
    conn = get_connection()
    rows = conn.execute("SELECT * FROM plants ORDER BY id DESC").fetchall()
    conn.close()

    plants = [row_to_dict(row) for row in rows]
    total_plants = len(plants)
    needs_watering = [p for p in plants if p["needs_watering_today"]]
    upcoming_watering = sorted(
        [p for p in plants if 0 <= p["days_until_water"] <= 3],
        key=lambda x: x["days_until_water"],
    )
    recently_added = sorted(plants, key=lambda x: (x["date_added"], x["id"]), reverse=True)[:4]

    return jsonify(
        {
            "total_plants": total_plants,
            "needs_watering_count": len(needs_watering),
            "upcoming_watering_count": len(upcoming_watering),
            "needs_watering": needs_watering,
            "upcoming_watering": upcoming_watering,
            "recently_added": recently_added,
        }
    )


@app.route("/api/plants", methods=["POST"])
def create_plant():
    """Create a new plant record in SQLite."""
    data = request.get_json(silent=True)
    cleaned, error = validate_plant_payload(data)
    if error:
        return jsonify({"error": error}), 400

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO plants (
            name, plant_type, image_url, date_added,
            watering_frequency, last_watered_date, next_watering_date,
            fertilizer_reminder_date, notes, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        """,
        (
            cleaned["name"],
            cleaned["plant_type"],
            cleaned["image_url"],
            cleaned["date_added"],
            cleaned["watering_frequency"],
            cleaned["last_watered_date"],
            cleaned["next_watering_date"],
            cleaned["fertilizer_reminder_date"],
            cleaned["notes"],
        ),
    )
    conn.commit()
    new_id = cursor.lastrowid
    row = conn.execute("SELECT * FROM plants WHERE id = ?", (new_id,)).fetchone()
    conn.close()

    return jsonify({"message": "Plant added successfully!", "plant": row_to_dict(row)}), 201


@app.route("/api/plants/<int:plant_id>", methods=["PUT"])
def update_plant(plant_id):
    """Update an existing plant record in SQLite."""
    data = request.get_json(silent=True)
    cleaned, error = validate_plant_payload(data)
    if error:
        return jsonify({"error": error}), 400

    conn = get_connection()
    existing = conn.execute("SELECT * FROM plants WHERE id = ?", (plant_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Plant not found."}), 404

    conn.execute(
        """
        UPDATE plants
        SET name = ?, plant_type = ?, image_url = ?, date_added = ?,
            watering_frequency = ?, last_watered_date = ?, next_watering_date = ?,
            fertilizer_reminder_date = ?, notes = ?
        WHERE id = ?
        """,
        (
            cleaned["name"],
            cleaned["plant_type"],
            cleaned["image_url"],
            cleaned["date_added"],
            cleaned["watering_frequency"],
            cleaned["last_watered_date"],
            cleaned["next_watering_date"],
            cleaned["fertilizer_reminder_date"],
            cleaned["notes"],
            plant_id,
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM plants WHERE id = ?", (plant_id,)).fetchone()
    conn.close()

    return jsonify({"message": "Plant updated successfully!", "plant": row_to_dict(updated)})


@app.route("/api/plants/<int:plant_id>", methods=["DELETE"])
def delete_plant(plant_id):
    """Delete a plant record from SQLite."""
    conn = get_connection()
    existing = conn.execute("SELECT * FROM plants WHERE id = ?", (plant_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Plant not found."}), 404

    conn.execute("DELETE FROM plants WHERE id = ?", (plant_id,))
    conn.commit()
    conn.close()

    return jsonify({"message": "Plant deleted successfully!"})


@app.route("/api/plants/<int:plant_id>/water", methods=["POST"])
def mark_as_watered(plant_id):
    """Mark a plant as watered today and calculate its next watering date."""
    conn = get_connection()
    existing = conn.execute("SELECT * FROM plants WHERE id = ?", (plant_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Plant not found."}), 404

    today_str = datetime.now().strftime("%Y-%m-%d")
    next_watering = calculate_next_watering_date(today_str, existing["watering_frequency"])

    conn.execute(
        """
        UPDATE plants
        SET last_watered_date = ?, next_watering_date = ?
        WHERE id = ?
        """,
        (today_str, next_watering, plant_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM plants WHERE id = ?", (plant_id,)).fetchone()
    conn.close()

    return jsonify(
        {
            "message": f"{existing['name']} marked as watered! Next watering: {next_watering}.",
            "plant": row_to_dict(updated),
        }
    )


@app.route("/api/upload", methods=["POST"])
def upload_image():
    """Upload a plant image file and return its local static URL."""
    if "image" not in request.files:
        return jsonify({"error": "No image file provided."}), 400

    file = request.files["image"]
    if not file or file.filename == "":
        return jsonify({"error": "Please choose an image file."}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Unsupported file type. Use PNG, JPG, GIF, WEBP, or SVG."}), 400

    safe_name = secure_filename(file.filename)
    unique_name = f"{uuid.uuid4().hex[:8]}_{safe_name}"
    save_path = os.path.join(UPLOAD_FOLDER, unique_name)
    file.save(save_path)

    return jsonify({"image_url": f"/static/uploads/{unique_name}"}), 201


@app.route("/api/demo-data", methods=["POST"])
def load_demo_data():
    """
    Insert clearly marked demo plants so students/reviewers can explore
    the dashboard and reminders without entering data manually.
    """
    today = datetime.now().date()
    demo_plants = [
        {
            "name": "Monstera Deliciosa",
            "plant_type": "Indoor Tropical",
            "image_url": "/static/images/monstera.svg",
            "date_added": (today - timedelta(days=10)).strftime("%Y-%m-%d"),
            "watering_frequency": "Weekly",
            "last_watered_date": (today - timedelta(days=8)).strftime("%Y-%m-%d"),
            "fertilizer_reminder_date": (today + timedelta(days=2)).strftime("%Y-%m-%d"),
            "notes": "Keep in bright, indirect sunlight. Mist leaves occasionally.",
        },
        {
            "name": "Snake Plant",
            "plant_type": "Succulent / Air Purifier",
            "image_url": "/static/images/snake-plant.svg",
            "date_added": (today - timedelta(days=6)).strftime("%Y-%m-%d"),
            "watering_frequency": "Weekly",
            "last_watered_date": (today - timedelta(days=5)).strftime("%Y-%m-%d"),
            "fertilizer_reminder_date": (today + timedelta(days=12)).strftime("%Y-%m-%d"),
            "notes": "Low maintenance. Let soil dry completely between waterings.",
        },
        {
            "name": "Boston Fern",
            "plant_type": "Indoor Fern",
            "image_url": "/static/images/fern.svg",
            "date_added": (today - timedelta(days=3)).strftime("%Y-%m-%d"),
            "watering_frequency": "Every 2 Days",
            "last_watered_date": (today - timedelta(days=2)).strftime("%Y-%m-%d"),
            "fertilizer_reminder_date": (today - timedelta(days=1)).strftime("%Y-%m-%d"),
            "notes": "Loves humidity and consistently moist soil.",
        },
        {
            "name": "Jade Succulent",
            "plant_type": "Succulent",
            "image_url": "/static/images/succulent.svg",
            "date_added": today.strftime("%Y-%m-%d"),
            "watering_frequency": "Daily",
            "last_watered_date": (today - timedelta(days=1)).strftime("%Y-%m-%d"),
            "fertilizer_reminder_date": (today + timedelta(days=5)).strftime("%Y-%m-%d"),
            "notes": "Placed on sunny windowsill. Demo sample plant.",
        },
    ]

    conn = get_connection()
    cursor = conn.cursor()
    for p in demo_plants:
        next_water = calculate_next_watering_date(p["last_watered_date"], p["watering_frequency"])
        cursor.execute(
            """
            INSERT INTO plants (
                name, plant_type, image_url, date_added,
                watering_frequency, last_watered_date, next_watering_date,
                fertilizer_reminder_date, notes, is_demo
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (
                p["name"],
                p["plant_type"],
                p["image_url"],
                p["date_added"],
                p["watering_frequency"],
                p["last_watered_date"],
                next_water,
                p["fertilizer_reminder_date"],
                p["notes"],
            ),
        )
    conn.commit()
    conn.close()

    return jsonify({"message": "4 demo plants loaded! (Marked with a Demo badge)"}), 201


if __name__ == "__main__":
    app.run(debug=True, port=5000)
