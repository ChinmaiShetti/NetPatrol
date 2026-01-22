from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from flask_session import Session
from flask_cors import CORS
import os
import json
import hashlib
from datetime import datetime
from functools import wraps

# Import route generation module
import sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'modules'))

app = Flask(__name__, static_folder='static', static_url_path='/static')
app.config['SECRET_KEY'] = 'your-secret-key-change-in-production'
app.config['SESSION_TYPE'] = 'filesystem'
app.config['SESSION_FILE_DIR'] = os.path.join(os.path.dirname(__file__), 'data', 'flask_session')
Session(app)
CORS(app)

# Ensure data directories exist
os.makedirs(os.path.join(os.path.dirname(__file__), 'data'), exist_ok=True)
os.makedirs(os.path.join(os.path.dirname(__file__), 'data', 'flask_session'), exist_ok=True)
os.makedirs(os.path.join(os.path.dirname(__file__), 'outputs'), exist_ok=True)

USERS_FILE = os.path.join(os.path.dirname(__file__), 'data', 'users.json')

# Initialize users file if it doesn't exist
if not os.path.exists(USERS_FILE):
    with open(USERS_FILE, 'w') as f:
        json.dump({}, f)

def load_users():
    """Load users from JSON file"""
    try:
        with open(USERS_FILE, 'r') as f:
            return json.load(f)
    except:
        return {}

def save_users(users):
    """Save users to JSON file"""
    with open(USERS_FILE, 'w') as f:
        json.dump(users, f, indent=2)

def login_required(f):
    """Decorator to require login for routes"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'username' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

# ============= AUTHENTICATION ROUTES =============

@app.route('/')
def index():
    """Redirect to login or dashboard based on session"""
    if 'username' in session:
        return redirect(url_for('dashboard'))
    return redirect(url_for('login'))

@app.route('/login')
def login():
    """Render login page"""
    if 'username' in session:
        return redirect(url_for('dashboard'))
    return render_template('login.html')

@app.route('/api/register', methods=['POST'])
def register():
    """Register a new user"""
    data = request.get_json()
    username = data.get('username', '').strip()
    password = data.get('password', '')
    full_name = data.get('full_name', '').strip()
    
    if not username or not password:
        return jsonify({'success': False, 'message': 'Username and password are required'}), 400
    
    users = load_users()
    
    if username in users:
        return jsonify({'success': False, 'message': 'Username already exists'}), 400
    
    # Store user (NOTE: In production, hash the password!)
    users[username] = {
        'password': password,
        'full_name': full_name,
        'created_at': datetime.now().isoformat()
    }
    save_users(users)
    
    return jsonify({'success': True, 'message': 'Registration successful'})

@app.route('/api/login', methods=['POST'])
def api_login():
    """Login user"""
    data = request.get_json()
    username = data.get('username', '').strip()
    password = data.get('password', '')
    
    if not username or not password:
        return jsonify({'success': False, 'message': 'Username and password are required'}), 400
    
    users = load_users()
    
    if username not in users or users[username]['password'] != password:
        return jsonify({'success': False, 'message': 'Invalid username or password'}), 401
    
    # Create session
    session['username'] = username
    session['full_name'] = users[username].get('full_name', username)
    
    return jsonify({'success': True, 'message': 'Login successful'})

@app.route('/api/logout', methods=['POST'])
def logout():
    """Logout user"""
    session.clear()
    return jsonify({'success': True, 'message': 'Logged out successfully'})

# ============= MAIN APPLICATION ROUTES =============

@app.route('/dashboard')
@login_required
def dashboard():
    """Render main dashboard"""
    return render_template('dashboard.html', username=session.get('full_name', session.get('username')))

@app.route('/blockchain-patrol')
@login_required
def blockchain_patrol():
    """Render blockchain patrol module"""
    return render_template('blockchain_patrol.html', username=session.get('username'))

@app.route('/location-validator')
@login_required
def location_validator():
    """Render location validation module"""
    return render_template('location_validator.html', username=session.get('username'))

@app.route('/route-generator')
@login_required
def route_generator():
    """Render route generator module"""
    return render_template('route_generator.html', username=session.get('username'))

# ============= ROUTE GENERATOR API =============

@app.route('/api/routes', methods=['POST'])
@login_required
def api_routes():
    """Generate patrol routes"""
    try:
        from modules.real_routes import generate_routes
        
        data = request.get_json(silent=True) or {}
        place = data.get('place', '').strip()
        vehicles = data.get('vehicles', 1)
        
        if not place:
            return jsonify({'error': 'place is required'}), 400
        
        try:
            vehicles = int(vehicles)
            if vehicles < 1:
                raise ValueError
        except Exception:
            return jsonify({'error': 'vehicles must be a positive integer'}), 400
        
        try:
            result = generate_routes(place, vehicles)
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500
        
        # Build response with URLs
        overview_url = f"/outputs/{result['run_id']}/full_patrol_overview.png"
        vehicles_data = []
        colors = ['red', 'blue', 'green', 'orange', 'purple', 'yellow', 'cyan']
        
        for vid in range(1, vehicles + 1):
            vehicles_data.append({
                'id': vid,
                'color': colors[(vid - 1) % len(colors)],
                'route_image': f"/outputs/{result['run_id']}/vehicle_{vid}_route.png",
                'waypoints_json': f"/outputs/{result['run_id']}/vehicle_{vid}_waypoints.json",
                'waypoints': result['waypoints'].get(vid, []),
                'display_waypoints': result.get('display_waypoints', {}).get(vid, result['waypoints'].get(vid, []))
            })
        
        payload = {
            'run_id': result['run_id'],
            'geocode_source': result['geocode_source'],
            'overview_url': overview_url,
            'center': result.get('center', {}),
            'vehicles': vehicles_data
        }
        
        return jsonify(payload)
    except ImportError:
        return jsonify({'error': 'Route generation module not found'}), 500

# ============= STATIC FILE SERVING FOR OUTPUTS =============

@app.route('/outputs/<path:filename>')
@login_required
def serve_outputs(filename):
    """Serve generated route files"""
    from flask import send_from_directory
    outputs_dir = os.path.join(os.path.dirname(__file__), 'outputs')
    return send_from_directory(outputs_dir, filename)

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    print(f"\n🚀 Unified Patrol Management System")
    print(f"📍 Running on http://localhost:{port}")
    print(f"🔐 Default credentials: Create a new account on first run\n")
    app.run(host='0.0.0.0', port=port, debug=True)
