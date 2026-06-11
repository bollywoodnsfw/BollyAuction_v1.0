document.getElementById('loginForm').addEventListener('submit', async function (e) {
    e.preventDefault(); // Prevent default form submission
    
    let isValid = true;
    let identifier=document.getElementById("identifier").value
    if (isValid) {
        // Fetch API for AJAX request
        const response = await fetch('/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                identifier,
                password: document.getElementById('password').value
            })
        });

        const result = await response.json();

        if (!response.ok) {
            // Show error alert if login fails
            alert(result.message);
        } else {
            // Redirect to the homepage on successful login
           // window.location.href = '/';
           window.location.reload();
        }
    }
});

function ShowLoginModal() {
    document.getElementById("loginModal").classList.remove("hidden");
}

function HideLoginModal() {
    document.getElementById("loginModal").classList.add("hidden");
}

