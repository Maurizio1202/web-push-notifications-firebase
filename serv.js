// Importa le librerie necessarie
const express = require('express'); 
const bodyParser = require('body-parser'); 
const admin = require('firebase-admin'); 
const path = require('path'); 
const cors = require('cors'); 
const multer = require('multer');

// Inizializza Firebase Admin SDK con le credenziali del service account
const serviceAccount = require(process.env.GOOGLE_APPLICATION_CREDENTIALS || './serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.YOUR_REGION.firebasedatabase.app/",
  storageBucket: 'YOUR_PROJECT_ID.appspot.com' // Imposta il bucket di storage
});

// Configurazione di Express
const app = express(); 
const port = 3000; 

// Configura Multer per usare la memoria anziché il disco
const upload = multer({ storage: multer.memoryStorage() });

// Configura il CORS per permettere l'accesso solo da domini specifici
const corsOptions = {
  origin: ['https://YOUR_PROJECT_ID.web.app', 'https://YOUR_BACKEND_URL'],
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  credentials: true,
  optionsSuccessStatus: 204
};
app.use(cors(corsOptions));
app.options('/send-notification', cors(corsOptions));
app.options('/register-token', cors(corsOptions));
app.options('/check-consent', cors(corsOptions));
app.options('*', cors(corsOptions)); // Gestione delle richieste preflight

// Middleware per il parsing del corpo delle richieste
app.use(bodyParser.json());

// Middleware per servire file statici
app.use(express.static(path.join(__dirname, 'public')));
app.use('/send-notification', express.static(path.join(__dirname, 'public/send-notification')));

// Endpoint per verificare se il dispositivo ha già acconsentito
app.get('/check-consent', (req, res) => {
    const deviceId = req.query.deviceId;
    const ref = admin.database().ref(`consents/${deviceId}`);
    ref.once('value', (snapshot) => {
        const consented = snapshot.exists();
        res.json({ consented });
    });
});

// Endpoint per memorizzare il consenso dell'utente
app.post('/store-consent', (req, res) => {
    const { token, deviceId } = req.body;
    const ref = admin.database().ref(`consents/${deviceId}`);
    ref.set({ token, consented: true })
        .then(() => res.json({ success: true }))
        .catch(error => res.status(500).json({ error: error.message }));
});

// Funzione per aggiornare le statistiche degli iscritti
function updateStats(type, change = 1) {
  const statsRef = admin.database().ref('stats');

  statsRef.once('value').then(snapshot => {
    const stats = snapshot.val() || {
      totalSubscriptions: 0,
      currentSubscribers: 0,
      unSubscribers: 0,
    };

    switch (type) {
      case 'newSubscriber':
        stats.currentSubscribers += change; 
        stats.totalSubscriptions += change; 
        break;
      case 'unsubscriber':
        stats.currentSubscribers -= change;
        stats.unSubscribers += change;
        break;
    }

    statsRef.set(stats);
  }).catch(error => {
    console.error('Errore nell\'aggiornamento delle statistiche:', error);
  });
}

// Endpoint per memorizzare il token nel database
app.post('/register-token', (req, res) => {
  const { token, isRefresh } = req.body;

  if (!token) {
    console.log('Token mancante nella richiesta.');
    return res.status(400).send('Il token è richiesto.');
  }

  if (isRefresh) {
    console.log('Token refresh received:', token);
    // Aggiorna il token ma non aggiornare le statistiche
    return res.status(200).send({ message: 'Token refreshed successfully' });
  }

  const tokensRef = admin.database().ref('tokens');

  tokensRef.orderByKey().equalTo(token).once('value', (snapshot) => {
    if (snapshot.exists()) {
      console.log('Token già presente nel database:', token);
      return res.status(200).send({ message: 'Token già registrato' });
    } else {
      tokensRef.once('value', (snapshot) => {
        const tokens = snapshot.val();
        let oldToken = null;

        for (let key in tokens) {
          if (tokens[key].deviceId === req.body.deviceId) {
            oldToken = key;
            break;
          }
        }

        if (oldToken) {
          tokensRef.child(oldToken).remove();
        }

        tokensRef.child(token).set({
          lastUpdated: new Date().toISOString(),
          deviceId: req.body.deviceId
        }, (error) => {
          if (error) {
            console.error('Errore nel salvataggio del token:', error);
            res.status(500).send('Errore nel salvataggio del token');
          } else {
            res.status(200).send({ message: 'Token salvato con successo' });
            updateStats('newSubscriber', 1);
          }
        });
      });
    }
  });
});

// Endpoint per inviare una notifica a tutti i token registrati
app.post('/send-notification', upload.single('image'), (req, res) => {
  const bucket = admin.storage().bucket();
  const { title, body, url, scheduleTime } = req.body;
  let imageUrl = null;

  if (scheduleTime) {
    // Se è presente scheduleTime, salva l'evento per inviarlo più tardi
    console.log('Notifica programmata per:', scheduleTime);
    scheduleNotification({ title, body, url, imageUrl: req.file, scheduleTime }, res);
  } else {
    // Se non è programmata, invia immediatamente
    if (req.file) {
      const blob = bucket.file(Date.now() + '-' + req.file.originalname);
      const blobStream = blob.createWriteStream({
        metadata: {
          contentType: req.file.mimetype
        }
      });

      blobStream.on('error', (err) => {
        console.error('Errore durante il caricamento su Firebase Storage:', err);
        return res.status(500).send('Errore durante il caricamento dell\'immagine');
      });

      blobStream.on('finish', async () => {
        try {
          const options = {
            version: 'v4',
            action: 'read',
            expires: Date.now() + 60 * 60 * 1000,
          };

          const [signedUrl] = await blob.getSignedUrl(options);

          console.log('Immagine caricata su Firebase Storage e URL firmato generato:', signedUrl);

          sendNotification(title, body, url, signedUrl, res);
        } catch (err) {
          console.error('Errore durante la generazione dell\'URL firmato:', err);
          return res.status(500).send('Errore durante la generazione dell\'URL firmato');
        }
      });

      blobStream.end(req.file.buffer);
    } else {
      sendNotification(title, body, url, imageUrl, res);
    }
  }
});

function sendNotification(title, body, url, imageUrl, res) {
  admin.database().ref('tokens').once('value', (snapshot) => {
    const tokensData = snapshot.val();
    const tokens = Object.keys(tokensData);

    if (tokens.length === 0) { 
      return res.status(404).send('Nessun token trovato.');
    }

    const message = {
      notification: {
        title: title,
        body: body,
        image: imageUrl || undefined
      },
      data: {
        url: url || 'https://YOUR_PROJECT_ID.web.app/' 
      },
      tokens: tokens
    };

    admin.messaging().sendEachForMulticast(message)
      .then((response) => {
        const failedTokens = [];
        let unsubscribeCount = 0; // Variabile per il numero di disiscritti

        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            console.error('Errore nell\'invio al token:', tokens[idx], resp.error);

            // Controlla se l'errore è legato a un token non valido
            if (resp.error.code === 'messaging/invalid-registration-token' ||
                resp.error.code === 'messaging/registration-token-not-registered') {
              failedTokens.push(tokens[idx]);
              unsubscribeCount++; // Incrementa il contatore dei disiscritti
            }
          }
        });

        // Rimuovi i token non validi e i rispettivi deviceId dal database
        const removePromises = failedTokens.map(token => {
          const deviceId = tokensData[token].deviceId; // Ottieni il deviceId associato
          const deviceRemoval = admin.database().ref('consents').child(deviceId).remove();
          const tokenRemoval = admin.database().ref('tokens').child(token).remove();
          return Promise.all([tokenRemoval, deviceRemoval]);
        });

        Promise.all(removePromises)
          .then(() => {
            console.log('Token e dispositivi non validi rimossi dal database:', failedTokens);
            // Aggiorna le statistiche con il numero di disiscritti
            if (unsubscribeCount > 0) {
              updateStats('unsubscriber', unsubscribeCount);
            }
            res.status(200).send({ 
              message: 'Notifica inviata con successo con pulizia di token e dispositivi non validi',
              success: true,
              successCount: response.successCount,
              failureCount: response.failureCount,
              failedTokens: failedTokens 
            });
          })
          .catch((error) => {
            console.error('Errore nella rimozione di token e dispositivi non validi:', error);
            res.status(500).send({ 
              message: 'Notifica inviata, ma errore nella pulizia di token e dispositivi non validi',
              success: false,
              error: error.message 
            });
          });
      })
      .catch((error) => { 
        console.error('Errore nell\'invio della notifica:', error);
        res.status(500).send({ message: 'Errore nell\'invio della notifica', success: false });
      });
  });
}


// Funzione per pianificare l'invio della notifica
function scheduleNotification(notificationData, res) {
  const { title, body, url, imageUrl, scheduleTime } = notificationData;

  const scheduleDate = new Date(scheduleTime);
  const delay = scheduleDate - new Date();

  console.log('Data di programmazione:', scheduleDate);
  console.log('Data corrente:', new Date());
  console.log('Delay calcolato:', delay);

  if (delay < 0) {
    return res.status(400).send({ message: 'La data di programmazione è nel passato.' });
  }

  setTimeout(() => {
    sendNotification(title, body, url, imageUrl, res);
  }, delay);

  console.log('Notifica pianificata per:', scheduleTime);

  // Invia una risposta al client indicando che la notifica è stata programmata
  res.status(200).send({ 
    message: 'Notifica programmata con successo',
    success: true
  });
}

// Avvia il server sulla porta specificata
app.listen(port, () => {
  console.log(`Server in ascolto sulla porta ${port}`);
});

// Endpoint per ottenere le statistiche attuali
app.get('/get-stats', (req, res) => {
  const statsRef = admin.database().ref('stats');
  statsRef.once('value').then(snapshot => {
    const stats = snapshot.val();
    res.json(stats);
  }).catch(error => {
    console.error('Errore nel recupero delle statistiche:', error);
    res.status(500).json({ error: 'Errore nel recupero delle statistiche' });
  });
});