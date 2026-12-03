/* Isolated gallery interactions. No imports, requests, storage or business actions. */
(() => {
    'use strict';
    const root = document.querySelector('[data-design-gallery]');
    if (!root) return;
    let opener = null;
    const toast = document.getElementById('dsNotification');
    let toastTimer;
    function notify(message) {
        clearTimeout(toastTimer);
        toast.querySelector('[data-notification-text]').textContent = message;
        toast.hidden = false;
        toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
    }
    root.querySelectorAll('[data-open-dialog]').forEach(button => {
        button.addEventListener('click', () => {
            opener = button;
            document.getElementById(button.dataset.openDialog).showModal();
        });
    });
    root.querySelectorAll('dialog').forEach(dialog => {
        dialog.addEventListener('close', () => { opener?.focus(); });
        dialog.querySelectorAll('[data-close-dialog]').forEach(button => {
            button.addEventListener('click', () => dialog.close());
        });
        dialog.querySelector('[data-demo-confirm]')?.addEventListener('click', () => {
            dialog.close();
            notify('Démonstration terminée. Aucune donnée ni inscription n’a été modifiée.');
        });
    });
    document.getElementById('dsNotificationClose').addEventListener('click', () => { toast.hidden = true; });
    document.getElementById('dsShowNotification').addEventListener('click', () => {
        notify('Exemple de notification. Aucune action métier n’a été exécutée.');
    });
    const password = document.getElementById('dsPassword');
    document.getElementById('dsPasswordToggle').addEventListener('click', event => {
        const visible = password.type === 'password';
        password.type = visible ? 'text' : 'password';
        event.currentTarget.setAttribute('aria-pressed', String(visible));
        event.currentTarget.setAttribute('aria-label', visible ? 'Masquer le mot de passe de démonstration' : 'Afficher le mot de passe de démonstration');
    });
    document.getElementById('dsDemoForm').addEventListener('submit', event => {
        event.preventDefault();
        document.getElementById('dsFormResult').textContent = 'Validation locale réussie. Ce formulaire de démonstration ne transmet aucune donnée.';
    });
})();
