var firebaseConfig = {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.YOUR_REGION.firebasedatabase.app/",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID",
};

// Inizializza Firebase con la configurazione fornita
firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// Funzione per generare un ID dispositivo univoco (puoi personalizzare la logica)
function generateDeviceId() {
    let deviceId = localStorage.getItem('deviceId');
    if (!deviceId) {
        deviceId = 'device-' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('deviceId', deviceId);
    }
    return deviceId;
}

// Funzione per richiedere il permesso di ricevere notifiche e ottenere il token
function requestPermission() {
    console.log('Requesting permission...');
    return messaging.requestPermission()
        .then(() => messaging.getToken({ vapidKey: 'YOUR_VAPID_PUBLIC_KEY' }))
        .then((currentToken) => {
            if (currentToken) {
                console.log('Token retrieved:', currentToken);
                sendTokenToServer(currentToken);
                storeUserConsent(currentToken); // Memorizza il consenso su Firebase
            } else {
                console.log('No registration token available. Request permission to generate one.');
            }
        })
        .catch((err) => {
            console.error('An error occurred while retrieving token. ', err);
        });
}

// Funzione per inviare il token al server
function sendTokenToServer(token) {
    const savedToken = localStorage.getItem('notificationToken');
    const deviceId = generateDeviceId();

    if (savedToken !== token) {
        console.log('Sending token to server:', token);
        fetch('https://YOUR_BACKEND_URL/register-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token, deviceId: deviceId })
        })
        .then(response => {
            console.log('Server response status:', response.status);
            if (!response.ok) {
                return response.text().then(text => { throw new Error(text) });
            }
            return response.json();  // Gestisce la risposta come JSON
        })
        .then(data => {
            console.log('Server response:', data);
            // Salva il token localmente solo se è stato inviato con successo
            localStorage.setItem('notificationToken', token);
        })
        .catch(error => {
            console.error('Error sending token to server:', error);
        });
    } else {
        console.log('Token not sent, already registered');
    }
}

// Funzione per memorizzare il consenso dell'utente su Firebase
function storeUserConsent(token) {
    const deviceId = generateDeviceId();
    fetch('https://YOUR_BACKEND_URL/store-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token, deviceId: deviceId })
    })
    .then(response => response.json())
    .then(data => {
        console.log('Consent stored successfully', data);
    })
    .catch(error => {
        console.error('Error storing consent:', error);
    });
}

// Funzione per verificare se l'utente ha già acconsentito su Firebase
function hasUserConsented() {
    const deviceId = generateDeviceId();
    return fetch(`https://YOUR_BACKEND_URL/check-consent?deviceId=${deviceId}`)
        .then(response => response.json())
        .then(data => data.consented); // Presumi che il server risponda con { consented: true/false }
}

// Mostra il modale per chiedere il consenso
function showConsentModal() {
    if (localStorage.getItem("noThanks") === "true") {
        console.log('User denied notifications.');
        return;
    }

    const modal = document.getElementById('consentModal');
    modal.style.display = 'flex';

    document.getElementById('allowButton').addEventListener('click', () => {
        modal.style.display = 'none';
        requestPermission(); // Richiede il permesso alle notifiche
    });

    document.getElementById('noThanksButton').addEventListener('click', () => {
        modal.style.display = 'none';
        console.log('User denied notifications.');
        localStorage.setItem("noThanks", "true");
    });
}

// Ascolta gli aggiornamenti del token
messaging.onTokenRefresh(() => {
    console.log('Token is being refreshed...');
    messaging.getToken({ vapidKey: 'YOUR_VAPID_PUBLIC_KEY' })
        .then((refreshedToken) => {
            console.log('Token refreshed:', refreshedToken);
            sendTokenToServer(refreshedToken);
        })
        .catch((err) => {
            console.error('Unable to retrieve refreshed token ', err);
        });
});

// Registra il Service Worker
navigator.serviceWorker.register('/firebase-messaging-sw.js')
    .then((registration) => {
        console.log('Service Worker registered with scope:', registration.scope);
        messaging.useServiceWorker(registration);
    })
    .catch((err) => {
        console.error('Service Worker registration failed: ', err);
    });

// Mostra il modale per chiedere il consenso solo se l'utente non ha già acconsentito
document.addEventListener('DOMContentLoaded', () => {
    hasUserConsented().then(consented => {
        if (!consented) {
            setTimeout(() => {
                showConsentModal();
            }, 5000); // 30 secondi
        }
    });
});
