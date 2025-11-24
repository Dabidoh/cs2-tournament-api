const express = require('express');
const app = express();

// 1. MUST use JSON body parser. MatchZy sends pure JSON.
app.use(express.json());

// 2. The Shared Secret (CRITICAL)
// Give this to the server admin: matchzy_remote_log_header_value "Bearer sk_secure_882"
const MATCH_SECRET = "Bearer sk_secure_882";

app.post('/webhooks/cs2', (req, res) => {
    // SECURITY CHECK: Reject fake data
    const authHeader = req.headers['authorization']; 
    // Note: MatchZy allows custom header keys. Ensure admin sets:
    // matchzy_remote_log_header_key "Authorization"
    
    if (authHeader !== MATCH_SECRET) {
        console.warn("Unauthorized attempt:", req.ip);
        return res.status(401).send('Unauthorized');
    }

    const payload = req.body;
    const eventType = payload.event; // e.g., "round_end", "map_result"

    console.log(`Received Event: ${eventType} for Match ${payload.matchid}`);

    // ROUTING LOGIC
    try {
        switch (eventType) {
            case 'series_start':
                handleSeriesStart(payload);
                break;
            case 'map_result':
                // CRITICAL: This is the only reliable way to know a map ended.
                // Do NOT rely on "round_end" to calculate map wins.
                handleMapEnd(payload); 
                break;
            case 'round_end':
                // payload.winner (string: "CT" or "TERRORIST")
                // payload.reason (int: 1=BombExploded, 7=Defused, 12=TimeRunOut...)
                handleRoundEnd(payload); 
                break;
            case 'series_end':
                handleSeriesEnd(payload);
                break;
            case 'backup_loaded':
                 // DANGER: The admin just rewound time.
                 // You MUST delete any database rows created after the timestamp in this payload.
                 handleRollback(payload);
                 break;
            default:
                // Log unhandled events (player_connect, etc.) for debugging
                console.log("Unhandled event:", eventType);
        }
    } catch (error) {
        console.error("Error processing webhook:", error);
    }

    // ALWAYS return 200 OK immediately.
    // If you delay (e.g., waiting for DB write), you will lag the game server.
    res.status(200).send('OK');
});

function handleMapEnd(data) {
    // Example: { event: 'map_result', matchid: 101, winner: 'team1', score_team1: 13, score_team2: 11, map_number: 0 }
    console.log(`Map Over! Winner: ${data.winner}`);
}

// --- PASTE THIS AT THE BOTTOM OF YOUR INDEX.JS ---

function handleRoundEnd(data) {
    // Logic for when a round ends
    console.log(`  > Round ${data.round_number || '?'} Ended.`);
    console.log(`  > Winner: ${data.winner} (Reason: ${data.reason})`);
    console.log(`  > Current Score: CT ${data.team1_score} - T ${data.team2_score}`);
}

function handleSeriesStart(data) {
    console.log(`  > Series Started! Match ID: ${data.matchid}`);
    console.log(`  > Teams: ${data.team1_name} vs ${data.team2_name}`);
}

function handleSeriesEnd(data) {
    console.log(`  > Series Over. Winner: ${data.winner}`);
}

function handleRollback(data) {
    console.log(`  !!! ROLLBACK DETECTED !!!`);
    console.log(`  > Server restored round ${data.round_restored}`);
    // TODO: Add database logic here to delete invalid rows
}

// Use the port Render assigns, or 3000 if running locally
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`CS2 Receiver listening on port ${PORT}`));