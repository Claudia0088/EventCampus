
const registerForm = document.getElementById("registerForm");
const registerMessage = document.getElementById("registerMessage");
const registerButton = document.getElementById("registerButton");

if (registerForm && registerMessage && registerButton) {
    const ui = window.EventCampusAuthUI.attach(registerForm, registerMessage, registerButton);
    // Same host/origin convention as the shared header; API route and payload unchanged.
    const registerApi = `${window.location.protocol === 'https:' ? window.location.origin : 'http://' + window.location.hostname + ':8080'}/api/auth/register`;
    let pending = false;
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (pending || !registerForm.reportValidity()) return;

        const firstName = document
            .getElementById("firstName")
            .value.trim();

        const lastName = document
            .getElementById("lastName")
            .value.trim();

        const email = document
            .getElementById("email")
            .value.trim();

        const password = document.getElementById("password").value;
        const confirmPassword =
            document.getElementById("confirmPassword").value;

        ui.message('');

        // Vérification des champs obligatoires
        if (!firstName || !lastName || !email) {
            ui.message('Veuillez remplir tous les champs obligatoires.', 'error');
            return;
        }

        // Vérification du mot de passe
        if (password.length < 8) {
            ui.message('Le mot de passe doit contenir au moins 8 caractères.', 'error');
            return;
        }

        // Vérification de la confirmation
        if (password !== confirmPassword) {
            const confirmation = document.getElementById('confirmPassword');
            confirmation.setCustomValidity('Les deux mots de passe ne correspondent pas.');
            confirmation.reportValidity();
            ui.message('Les deux mots de passe ne correspondent pas.', 'error');
            return;
        }

        pending = true;
        let redirecting = false;
        ui.busy(true, 'Création en cours…');
        ui.message('Création de ton compte en cours…');

        try {
            const response = await window.EventCampusApi.fetch(
                registerApi,
                {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        firstName: firstName,
                        lastName: lastName,
                        email: email,
                        password: password
                    })
                }
            );

            const text = await response.text();
            let message = '', result = null;
            try { result = JSON.parse(text); message = result?.message || ''; } catch { /* Only valid API responses confirm creation. */ }
            if (typeof message !== 'string' || /^\s*</.test(message)) message = '';

            if (response.ok && result && typeof result.message === 'string' && typeof result.email === 'string') {
                ui.message('Compte créé avec succès ! Redirection vers la connexion…', 'success');
                redirecting = true;

                registerForm.reset();

                setTimeout(function () {
                    window.location.href = "connexion.html";
                }, 1500);
            } else {
                ui.message(message || (response.ok ? 'Réponse du serveur invalide. Vérifie la création du compte avant de réessayer.' : 'Impossible de créer le compte. Réessaie dans quelques instants.'), 'error');
            }

        } catch (error) {
            console.error("Erreur d'inscription :", error);

            ui.message('Impossible de contacter le serveur. Vérifie ta connexion et réessaie.', 'error');
        } finally {
            if (!redirecting) { pending = false; ui.busy(false); }
        }
    });
} else {
    console.error(
        "Le formulaire d'inscription ou ses éléments sont introuvables."
    );
}
