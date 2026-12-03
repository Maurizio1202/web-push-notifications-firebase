document.addEventListener('DOMContentLoaded', () => {
    const sendNotificationButton = document.getElementById('sendNotification');
    const messageDiv = document.getElementById('message');  // Corretto per utilizzare l'ID "message"
    
    if (sendNotificationButton) {
        sendNotificationButton.addEventListener('click', (event) => {
            event.preventDefault();
            
            const title = document.getElementById('title').value;
            const body = document.getElementById('body').value;
            const url = document.getElementById('url').value;
            const image = document.getElementById('image').files[0];
            const scheduleTime = document.getElementById('scheduleTime').value;
            
            if (!title || !body) {
                messageDiv.textContent = "Per favore, compila sia il titolo che il corpo della notifica.";
                messageDiv.style.color = "red";
                return;
            }

            console.log('Form submitted with title:', title, ', body:', body, ', url:', url, 'schedule-time', scheduleTime);
            if (image) {
                console.log('Image selected:', image.name);
            }

            // Calcolo del ritardo (in millisecondi) se l'orario è stato impostato
            let delay = 0;
            if (scheduleTime) {
                const scheduleDate = new Date(scheduleTime);
                const currentDate = new Date();
                delay = scheduleDate - currentDate;

                if (delay < 0) {
                    messageDiv.textContent = "L'orario di programmazione deve essere nel futuro.";
                    messageDiv.style.color = "red";
                    return;
                }
            }

            const sendNotification = () => {
                const formData = new FormData();
                formData.append('title', title);
                formData.append('body', body);
                formData.append('url', url);
                if (image) {
                    formData.append('image', image);
                }

                console.log('Sending request to server...');
                fetch('https://YOUR_BACKEND_URL/send-notification', {
                    method: 'POST',
                    body: formData
                })
                .then(response => {
                    console.log('Server responded with status:', response.status);
                    if (!response.ok) {
                        return response.text().then(text => { throw new Error(text) });
                    }
                    return response.json();
                })
                .then(data => {
                    if (data.success) {
                        messageDiv.textContent = "Notifica inviata con successo!";
                        messageDiv.style.color = "green";
                    } else {
                        messageDiv.textContent = "Errore nell'invio della notifica.";
                        messageDiv.style.color = "red";
                    }
                })
                .catch(error => {
                    console.error('Error sending notification:', error);
                    messageDiv.textContent = "Errore nell'invio della notifica.";
                    messageDiv.style.color = "red";
                });
            }

            // Se c'è un ritardo, usa setTimeout, altrimenti invia immediatamente
            if (delay > 0) {
                messageDiv.textContent = `La notifica verrà inviata alle ${scheduleTime}.`;
                messageDiv.style.color = "blue";
                setTimeout(sendNotification, delay);
            } else {
                sendNotification();
            }
        });
    } else {
        console.error('sendNotification button not found');
    }
});
