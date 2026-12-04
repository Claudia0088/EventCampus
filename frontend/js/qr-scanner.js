(() => {
    const section = document.getElementById('scanner');
    if (!section) return;
    const api = `${window.location.protocol === 'https:' ? window.location.origin : 'http://' + window.location.hostname + ':8081'}/api/check-in`;
    const eventSelect = document.getElementById('scanEvent');
    const status = document.getElementById('scanStatus');
    const result = document.getElementById('scanResult');
    const image = document.getElementById('scanImage');
    const form = document.getElementById('scanImageForm');
    const refresh = document.getElementById('scanRefresh');
    let busy = false;
    const say = (message, state = 'info') => { status.textContent = message; status.dataset.state = state; };
    function controls() {
        image.disabled = busy || !eventSelect.value;
        form.querySelector('button').disabled = busy || !eventSelect.value;
        eventSelect.disabled = busy;
        refresh.disabled = busy;
    }
    function reset() { image.value = ''; result.textContent = ''; }
    async function request(path, options = {}) {
        const response = await fetch(api + path, {
            ...options, credentials: 'include', cache: 'no-store',
            headers: { Accept: 'application/json', ...options.headers }
        });
        let data;
        try { data = await response.json(); } catch { throw new Error('Réponse JSON du scanner invalide. Vérifiez le résultat avant de réessayer.'); }
        if (!response.ok) throw new Error(data.message || (response.status === 401 ? 'Session expirée. Reconnectez-vous.'
            : response.status === 403 ? 'Le scan est réservé aux ADMIN et MODERATOR connectés.'
                : response.status === 413 ? 'Image trop volumineuse. Choisissez une image de moins de 5 Mo.' : 'Scan indisponible. Réessayez.'));
        return data;
    }
    async function loadEvents() {
        reset(); say('Chargement des événements du jour…');
        busy = true; controls();
        try {
            const events = await request('/events');
            if (!Array.isArray(events)) throw new Error('Liste des événements indisponible.');
            eventSelect.replaceChildren(new Option('Choisir un événement', ''));
            events.forEach(event => eventSelect.add(new Option(event.title, String(event.idEvent))));
            say(events.length ? 'Choisissez l’événement, puis importez le fichier du QR code. La validation enregistre la présence.'
                : 'Aucun événement publié aujourd’hui (heure de Paris).');
        } catch (error) { say(error instanceof TypeError ? 'Serveur inaccessible. Réessayez.' : error.message, 'error'); }
        finally { busy = false; controls(); }
    }
    async function submit(body) {
        if (busy || !eventSelect.value) return;
        busy = true; controls();
        say('Vérification du billet et enregistrement de la présence…'); result.textContent = '';
        try {
            const data = await request('/scan-image', { method: 'POST', body, headers: { 'X-EventCampus-Scan': '1' } });
            if (!data || !['VALID', 'ALREADY_USED'].includes(data.code)) throw new Error('Résultat du scanner invalide. Aucune confirmation de présence disponible.');
            say(data.message || 'Réponse de validation reçue.', data.code === 'VALID' ? 'success' : 'used');
            result.textContent = `${data.student || ''}${data.scannedAt ? ' · ' + data.scannedAt.replace('T', ' ') + ' (Paris)' : ''}`;
            result.dataset.state = data.code === 'VALID' ? 'valid' : 'used';
        } catch (error) {
            say(error instanceof TypeError ? 'Connexion interrompue. Réessayez le même billet : la présence ne sera pas comptée deux fois.' : error.message, 'error');
        } finally { busy = false; image.value = ''; controls(); }
    }
    form.addEventListener('submit', event => {
        event.preventDefault(); const file = image.files[0];
        if (!file) { say('Choisissez un fichier image du QR code.', 'error'); return; }
        if (file.size > 5 * 1024 * 1024) { say('Image trop volumineuse (5 Mo maximum).', 'error'); return; }
        const body = new FormData(); body.append('eventId', eventSelect.value); body.append('image', file);
        submit(body);
    });
    eventSelect.addEventListener('change', () => {
        reset();
        controls();
        say(eventSelect.value ? 'Importez le fichier image du QR code.' : 'Choisissez un événement.');
    });
    refresh.addEventListener('click', loadEvents);
    document.getElementById('logoutButton')?.addEventListener('click', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener('hashchange', () => { if (window.location.hash !== '#scanner') reset(); });
    loadEvents();
})();
