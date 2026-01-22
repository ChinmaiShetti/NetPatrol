# Unified Patrol Management System

A comprehensive web application integrating three patrol management systems into a single unified platform with authentication.

## Features

### 🔐 Authentication System
- User registration and login
- Session-based authentication
- Protected routes

### 📊 Three Integrated Modules

1. **Blockchain Patrol Validation** (⛓️)
   - Interactive map with draggable patrol markers
   - 200m proximity detection
   - Blockchain-based encounter validation
   - Immutable records with proof of work

2. **Location Validator** (📍)
   - GPS-based location capture
   - Patrol car and officer tracking
   - Real-time validation
   - Map visualization

3. **Route Generator** (🗺️)
   - Multi-vehicle patrol route planning
   - Automatic zone distribution
   - Live map visualization
   - Downloadable route outputs

## Installation

1. **Install Python Dependencies**:
   ```bash
   cd c:\Users\chinm\Desktop\dfinal\unified_patrol_system
   pip install -r requirements.txt
   ```

2. **Run the Application**:
   ```bash
   python app.py
   ```

3. **Access the System**:
   - Open your browser to `http://localhost:5000`
   - Create a new account on first visit
   - Login and access all modules from the dashboard

## Usage

1. **Register/Login**: Create an account or login with existing credentials
2. **Dashboard**: View all three modules and select one to use
3. **Navigate**: Use the "Back to Dashboard" button to switch between modules
4. **Logout**: Click logout from the dashboard when done

## Project Structure

```
unified_patrol_system/
├── app.py                      # Main Flask application
├── requirements.txt            # Python dependencies
├── templates/                  # HTML templates
│   ├── login.html             # Authentication page
│   ├── dashboard.html         # Main navigation
│   ├── blockchain_patrol.html # Blockchain module
│   ├── location_validator.html # Location module
│   └── route_generator.html   # Route planning module
├── static/
│   ├── css/                   # Stylesheets
│   └── js/                    # JavaScript files
├── data/                       # User data and sessions
├── modules/                    # Route generation logic
└── outputs/                    # Generated route files
```

## Technologies

- **Backend**: Python, Flask, Flask-Session
- **Frontend**: HTML5, CSS3, JavaScript
- **Maps**: Leaflet.js
- **Route Planning**: OSMnx, NetworkX, Matplotlib
- **Geolocation**: Browser Geolocation API
- **Blockchain**: Custom JavaScript implementation

## Notes

- First time users should create an account
- All three previous systems remain unchanged as backups in their original folders
- Route generator requires internet connection for map data
- Location validator requires browser geolocation permission

## Credits

Integrates three patrol systems:
- NetPatrol (Blockchain validation)
- Location Validation System  
- Patrol Route Generator

Built with modern web technologies and a focus on user experience.
