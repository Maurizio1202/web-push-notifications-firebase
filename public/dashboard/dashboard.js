// Recupera le statistiche dal server
fetch('https://YOUR_BACKEND_URL/get-stats')
    .then(response => response.json())
    .then(stats => {
        const { totalSubscriptions, currentSubscribers, unSubscribers } = stats;
        // Crea il grafico per gli iscritti
        const ctxSubscribers = document.getElementById('subscribersChart').getContext('2d');
        new Chart(ctxSubscribers, {
            type: 'bar',
            data: {
                labels: ['Totale Iscrizioni', 'Iscritti Attuali', 'Disiscritti'],
                datasets: [{
                    label: '# di Utenti',
                    data: [totalSubscriptions, currentSubscribers, unSubscribers],
                    backgroundColor: ['#4caf50', '#3e95cd', '#f44336']
                }]
            }
        });
    })
    .catch(error => {
        console.error('Errore nel recupero delle statistiche:', error);
    });
