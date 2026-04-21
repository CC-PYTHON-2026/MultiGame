from flask import Flask, render_template
from flask_socketio import SocketIO, emit
from flask import request

app = Flask(__name__)
# The secret_key is sometimes required by Flask-SocketIO
app.config['SECRET_KEY'] = 'secret!' 
socketio = SocketIO(app, cors_allowed_origins="*")

players = {}

@app.route('/')
def index():
    # Make sure your HTML file is named 'index.html' and inside a folder called 'templates'
    return render_template('index.html')

@socketio.on('connect')
def handle_connect():
    players[request.sid] = {
        "x": 0, "y": 0.5, "z": 0, 
        "color": "#ff0000"
    }
    # This MUST be sent to tell the JS "spawned = true"
    emit('players', players, broadcast=True)
    print(f"User connected: {request.sid}. Total players: {len(players)}")

@socketio.on('move')
def handle_move(data):
    if request.sid in players:
        players[request.sid].update(data)
        emit('players', players, broadcast=True)
        # Optional: print(f"Move from {request.sid}: {data}") # Too spammy if working
    else:
        print(f"Warning: Move received from unknown SID {request.sid}")

@socketio.on('disconnect')
def handle_disconnect():
    if request.sid in players:
        del players[request.sid]
        emit('players', players, broadcast=True)

if __name__ == '__main__':
    # Use socketio.run, NOT app.run
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)