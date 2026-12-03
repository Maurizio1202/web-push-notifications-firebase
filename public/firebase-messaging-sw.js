self.addEventListener('push', function(event) {
    console.log('Push event received:', event);

    try {
        const data = event.data.json();
        console.log('Data received:', data);

        const options = {
            body: data.notification.body,
            icon: 'images/icon.png',
            badge: 'images/badge.png',
            image: data.notification.image,
            data: {
                url: data.data.url
            }
        };

        event.waitUntil(
            self.registration.showNotification(data.notification.title, options)
        );
    } catch (e) {
        console.error('Error processing push event data:', e);
    }
});

self.addEventListener('notificationclick', function(event) {
    console.log('Notification Clicked!');
    
    event.notification.close();
    const url = event.notification.data.url;
    console.log('URL to open:', url);

    if (!url) {
        console.error('No URL found in the notification data.');
        return;
    }

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
            if (windowClients.length > 0) {
                let matchingClient = null;
                for (let client of windowClients) {
                    if (client.url === url && 'focus' in client) {
                        matchingClient = client;
                        break;
                    }
                }
                if (matchingClient) {
                    console.log('Focusing on existing window:', matchingClient.url);
                    return matchingClient.focus();
                }
            }

            console.log('Opening new window with URL:', url);
            return clients.openWindow(url).then(windowClient => {
                console.log('New window opened:', windowClient);
                return windowClient;
            }).catch(error => {
                console.error('Error opening new window:', error);
            });
        }).catch(error => {
            console.error('Error in handling notification click:', error);
        })
    );

    console.log('Notification click processing completed.');
});
