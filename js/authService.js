const API_BASE_URL = 'http://127.0.0.1:8000/api/v1/'; 

function setAuthToken(token) {
    if (token) {
        localStorage.setItem('accessToken', token);
    } else {
        localStorage.removeItem('accessToken');
    }
}

function getAuthToken() {
    return localStorage.getItem('accessToken');
}

function getAuthHeader() {
    const token = getAuthToken();
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

/** Utility to display non-blocking toast messages on the frontend. */
function showNotification(message, type = 'success') {
    const container = document.getElementById('notificationContainer');
    if (!container) return; 
    
    const colorClass = type === 'error' ? 'bg-red-600 text-white' : (type === 'warning' ? 'bg-secondary text-white' : 'bg-accent text-white');
    
    const notification = document.createElement('div');
    notification.className = `p-4 rounded-lg shadow-deep ${colorClass} max-w-sm transition-all duration-300 transform translate-x-full opacity-0`;
    notification.innerHTML = `<p class="font-medium text-sm">${message}</p>`;

    container.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.remove('translate-x-full', 'opacity-0');
        notification.classList.add('translate-x-0', 'opacity-100');
    }, 10);

    setTimeout(() => {
        notification.classList.remove('translate-x-0', 'opacity-100');
        notification.classList.add('translate-x-full', 'opacity-0');
        notification.addEventListener('transitionend', () => notification.remove());
    }, 5000);
}

/** Standardized function for making authenticated API calls. */
async function fetchWithAuth(endpoint, method = 'GET', body = null) {
    const headers = {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
    };

    const config = { method, headers };
    if (body && method !== 'GET') {
        config.body = JSON.stringify(body);
    }

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
        const data = await response.json().catch(() => ({})); 

        if (!response.ok) {
            // Handle 401/403: session expired, force login
            if (response.status === 401 || response.status === 403) {
                setAuthToken(null); 
                const message = data.detail || data.error || data.message || `API Error: ${response.status}`;
                showNotification("Session expired or unauthorized. Please log in again.", 'error');
                setTimeout(() => window.location.href = 'role_based_dashboard.html', 1500);
                throw new Error(message);
            }
            // Handle 400: validation error
            if (response.status === 400 && Object.keys(data).length > 0) {
                 const firstKey = Object.keys(data)[0];
                 const message = Array.isArray(data[firstKey]) ? `${firstKey.toUpperCase()}: ${data[firstKey][0]}` : (data.detail || data[firstKey]);
                 throw new Error(message);
            }
            throw new Error(data.detail || `API Error: ${response.status}`);
        }
        return data;

    } catch (error) {
        const message = error.message || 'Network connection failed.';
        showNotification(message, 'error');
        throw new Error(message);
    }
}

/** Logs in user and stores JWT, then fetches full profile. */
async function loginUser(email, password) {
    // Note: We use basic fetch here as the token endpoint is public by design
    const response = await fetch(`${API_BASE_URL}auth/jwt/create/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
    });
    const data = await response.json();

    if (data.access) {
        setAuthToken(data.access);
        const profile = await fetchUserProfile();
        localStorage.setItem('userProfile', JSON.stringify(profile));
        return profile; 
    }
    const message = data.detail || 'Login failed. Check your email and password.';
    throw new Error(message);
}

/** Registers user, creates profile, and fetches profile. */
async function registerUser(registrationData) {
    // Djoser's registration endpoint
    const data = await fetchWithAuth('auth/users/', 'POST', registrationData);
    if (data.id) { 
        // Auto-login upon successful registration to get the token
        return await loginUser(registrationData.email, registrationData.password);
    }
    return data;
}

/** Fetches the full profile of the currently authenticated user. */
async function fetchUserProfile() {
    if (!getAuthToken()) {
        return null; 
    }
    try {
        return await fetchWithAuth('profile/me/');
    } catch (e) {
        // If the profile fetch fails (e.g., expired token), this automatically logs out the user
        // The fetchWithAuth error handler covers this.
        return null;
    }
}

/** Clears authentication state and redirects to homepage. */
function logoutUser() {
    setAuthToken(null);
    localStorage.removeItem('userProfile');
    window.location.href = 'homepage.html'; 
}

export { 
    API_BASE_URL, 
    getAuthToken, 
    fetchWithAuth, 
    loginUser, 
    registerUser, 
    fetchUserProfile,
    logoutUser,
    showNotification
};