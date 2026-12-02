/* Shared presentation helpers for the three migrated public pages. No API calls. */
(() => {
    'use strict';
    document.querySelectorAll('[data-password-toggle]').forEach(button => {
        const input = document.getElementById(button.dataset.passwordToggle);
        if (!input) return;
        button.addEventListener('click', () => {
            const visible = input.type === 'password';
            input.type = visible ? 'text' : 'password';
            button.setAttribute('aria-pressed', String(visible));
            const target = input.id === 'confirmPassword' ? 'la confirmation du mot de passe' : 'le mot de passe';
            button.setAttribute('aria-label', `${visible ? 'Masquer' : 'Afficher'} ${target}`);
        });
    });
    const root = new URL('../', document.currentScript.src);
    document.querySelectorAll('[data-current-year]').forEach(node => { node.textContent = String(new Date().getFullYear()); });
    // Shared form presentation. API decisions and payloads stay in auth.js / inscription.js.
    window.EventCampusAuthUI = {
        attach(form, message, button) {
            const label = button.querySelector('[data-submit-label]');
            const original = label?.textContent;
            const spinner = button.querySelector('[data-submit-spinner]');
            function clearField(input) {
                input.removeAttribute('aria-invalid');
                input.setCustomValidity('');
                document.getElementById(`${input.id}Error`)?.remove();
                const descriptions = (input.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== `${input.id}Error`);
                if (descriptions.length) input.setAttribute('aria-describedby', descriptions.join(' '));
                else input.removeAttribute('aria-describedby');
            }
            form.addEventListener('invalid', event => {
                const input = event.target;
                input.setAttribute('aria-invalid', 'true');
                const id = `${input.id}Error`;
                let error = document.getElementById(id);
                if (!error) {
                    error = document.createElement('p'); error.id = id; error.className = 'ec-field-error';
                    input.closest('.ec-field').append(error);
                }
                error.textContent = input.validationMessage;
                const descriptions = new Set((input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
                descriptions.add(id); input.setAttribute('aria-describedby', [...descriptions].join(' '));
            }, true);
            form.addEventListener('input', event => {
                if (!(event.target instanceof HTMLInputElement)) return;
                clearField(event.target);
                if (event.target.id === 'password') {
                    const confirmation = form.querySelector('#confirmPassword');
                    if (confirmation) clearField(confirmation);
                }
            });
            return {
                busy(value, text) {
                    form.setAttribute('aria-busy', String(value)); button.disabled = value;
                    if (label) label.textContent = value ? text : original;
                    if (spinner) spinner.hidden = !value;
                },
                message(text, state = 'info') {
                    message.textContent = text; message.dataset.state = state;
                    if (state === 'error') message.focus();
                }
            };
        }
    };
    function updateJoinLinks(session) {
        const pages = { USER: 'espace-user.html', MODERATOR: 'espace-moderator.html', ADMIN: 'espace-admin.html' };
        const page = session?.status === 200 && pages[session.user?.role];
        document.querySelectorAll('[data-session-join]').forEach(link => {
            link.href = new URL(`pages/${page || 'inscription.html'}`, root).href;
            link.querySelector('[data-join-label]').textContent = page ? 'Accéder à mon espace' : 'Rejoindre EventCampus';
        });
    }
    window.EventCampusSession?.ready.then(updateJoinLinks);
    window.addEventListener('pageshow', event => {
        if (event.persisted) window.EventCampusSession?.ready.then(updateJoinLinks);
    });
})();
