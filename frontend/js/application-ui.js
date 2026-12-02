/* Presentation adapter for existing feature DOM. No network or business decisions. */
(() => {
    const decorate = () => {
        document.querySelectorAll('.primary-button:not(.ec-button),.secondary-button:not(.ec-button)').forEach(button => {
            button.classList.add('ec-button');
            if (button.classList.contains('secondary-button')) button.classList.add('ec-button--secondary');
        });
        document.querySelectorAll('.admin-table-wrap').forEach((region, index) => {
            region.setAttribute('tabindex', '0'); region.setAttribute('role', 'region');
            region.setAttribute('aria-label', index === 0 ? 'Utilisateurs, tableau défilant' : 'Événements, tableau défilant');
        });
    };
    decorate(); new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
    let adminTrigger = null;
    document.addEventListener('click', event => {
        if (!event.target.closest('dialog')) adminTrigger = event.target.closest('button');
    }, true);
    for (const id of ['userActionDialog', 'categoryDialog']) {
        document.getElementById(id)?.addEventListener('close', () => {
            const fallback = document.getElementById('adminMessage');
            const target = adminTrigger?.isConnected ? adminTrigger : fallback;
            if (target) { if (target === fallback) target.setAttribute('tabindex', '-1'); target.focus(); }
        });
    }
    const set = (id, text) => { const target = document.getElementById(id); if (target) target.textContent = text; };
    function overview() {
        const state = window.EventCampusRegistrations?.snapshot();
        if (!state || !document.getElementById('overviewActive')) return;
        const active = state.items.filter(item => item.status === 'REGISTERED');
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const upcoming = active.filter(item => item.event.eventDate >= today).sort((a,b) => `${a.event.eventDate}T${a.event.eventTime}`.localeCompare(`${b.event.eventDate}T${b.event.eventTime}`));
        set('overviewActive', state.loaded ? String(active.length) : '—');
        set('overviewUpcoming', state.loaded ? String(upcoming.length) : '—');
        set('overviewFreshness', state.loaded && !state.fresh ? 'Dernières données chargées : actualise les billets pour vérifier leur état.' : 'Calculé à partir de tes inscriptions.');
        const next = document.getElementById('nextTicket');
        const ui = window.EventCampusEventUI;
        if (!next || !ui) return;
        if (upcoming[0]) {
            const link = ui.node('a','ec-button ec-button--secondary','Retrouver mon billet'); link.href = '#inscriptions';
            next.replaceChildren(ui.node('span','ec-eyebrow','Ton prochain rendez-vous'),ui.node('h3','',upcoming[0].event.title),ui.node('p','ec-help',ui.date(upcoming[0].event)),link);
        } else next.replaceChildren(ui.node('h3','',state.loaded ? 'La suite reste à découvrir.' : 'Tes billets se préparent…'),ui.node('p','ec-help',state.loaded ? 'Explore le catalogue pour trouver ta prochaine expérience.' : 'Les informations apparaîtront après une réponse valide du serveur.'));
    }
    document.addEventListener('eventcampus:registrations', overview); overview();
})();
