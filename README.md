# 🌿 Plant Care Reminder

A simple, beginner-friendly, responsive web application that helps users manage their plants and track watering and fertilizer reminders.

> **"Take Care of Your Plants, Grow a Greener Future."**

## Features

- **Homepage**: Nature-inspired green & white design with quick-start actions.
- **Live Dashboard**: Shows total plants, plants needing watering, upcoming watering reminders, and recently added plants from SQLite.
- **Add Plant**: Form with validation for Plant Name, Plant Type, Plant Image (built-in illustrations, URL, or file upload), Date Added, Watering Frequency (`Daily`, `Every 2 Days`, `Weekly`), Last Watered Date, Fertilizer Reminder Date, and Notes.
- **My Plants**: Responsive cards with search, last watered date, auto-calculated next watering date, **Edit**, and **Delete**.
- **Reminders**: Highlights overdue watering and fertilizer reminders, with a one-click **Mark as Watered** button that automatically recalculates the next watering date.
- **Demo Data**: Optional **Load Demo Plants** button clearly marked with a `Demo` badge.

## Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Python 3 + Flask
- **Database**: SQLite (`plants.db`)

## How to Install and Run Locally

1. **Open a terminal** in the project folder:
   ```bash
   cd "Plant Care Reminder"
   ```

2. **Create and activate a virtual environment**:
   - On macOS / Linux:
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```
   - On Windows:
     ```bash
     python -m venv venv
     venv\Scripts\activate
     ```

3. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

4. **Run the Flask server**:
   ```bash
   python app.py
   ```

5. **Open the website** in your browser:
   ```
   http://127.0.0.1:5000
   ```
