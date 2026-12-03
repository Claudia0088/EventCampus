const API_BASE_URL =
    `${window.location.protocol === 'https:' ? window.location.origin : 'http://' + window.location.hostname + ':8080'}/api/auth`;

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");

// Redirection selon le rôle de l'utilisateur.
function obtenirPageSelonRole(role) {
    const roleNormalise = String(role || "")
        .trim()
        .toUpperCase();

    const pages = {
        USER: "espace-user.html",
        MODERATOR: "espace-moderator.html",
        ADMIN: "espace-admin.html"
    };

    return pages[roleNormalise] || null;
}

if (!loginForm || !loginMessage) {
    console.error(
        "Formulaire de connexion ou message introuvable."
    );
} else {
    const loginButton = loginForm.querySelector('[type="submit"]');
    const ui = window.EventCampusAuthUI.attach(loginForm, loginMessage, loginButton);
    let pending = false;
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (pending || !loginForm.reportValidity()) return;

        const email =
            document.getElementById("email").value.trim();

        const password =
            document.getElementById("password").value;

        pending = true;
        ui.busy(true, 'Connexion en cours…');
        ui.message('Vérification de tes identifiants…');
        let redirecting = false;

        try {
            const response = await window.EventCampusApi.fetch(
                `${API_BASE_URL}/login`,
                {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },
                    body: JSON.stringify({
                        email: email,
                        password: password
                    })
                }
            );

            const result = await response.json().catch(() => null);

            if (!response.ok) {
                ui.message(typeof result?.message === 'string' ? result.message : 'La connexion a échoué. Vérifie tes identifiants et réessaie.', 'error');
                return;
            }

            if (!obtenirPageSelonRole(result?.role)) {
                ui.message('La réponse de connexion est invalide ou le rôle est inconnu. Contacte l’administration.', 'error');
                return;
            }
            const sessionResponse = await window.EventCampusApi.fetch(`${API_BASE_URL}/me`, {
                credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }
            });
            if (!sessionResponse.ok) {
                ui.message('La session n’a pas été confirmée. Vérifie que le site et l’API utilisent le même hôte et que les cookies sont autorisés, puis réessaie.', 'error');
                return;
            }
            const sessionUser = await sessionResponse.json();
            const page = obtenirPageSelonRole(sessionUser?.role);

            if (!page) {
                ui.message('Le rôle de ce compte est inconnu. Contacte l’administration.', 'error');
                return;
            }

            try {
                localStorage.setItem('loggedIn', 'true');
                localStorage.setItem('userEmail', sessionUser.email || email);
            } catch { /* Server session remains authoritative when browser storage is unavailable. */ }

            ui.message('Connexion confirmée. Ouverture de ton espace…', 'success');
            redirecting = true;

            window.location.href = new URL(
                page,
                window.location.href
            ).href;

        } catch (error) {
            console.error(
                "Erreur de connexion :",
                error
            );

            ui.message('Impossible de communiquer avec le serveur. Réessaie dans quelques instants.', 'error');
        } finally {
            if (!redirecting) { pending = false; ui.busy(false); }
        }
    });
}
