function initializeUsers() {
    const table = document.getElementById('users-table');
    const list = document.getElementById('users-list');
    const template = document.getElementById('user-row-template');
    const loading = document.getElementById('users-loading');
    const errorMessage = document.getElementById('users-error');
    const emptyMessage = document.getElementById('users-empty');
    const pagination = document.getElementById('users-pagination');
    const previousButton = document.getElementById('users-previous');
    const nextButton = document.getElementById('users-next');
    const pageInfo = document.getElementById('users-page-info');

    let currentPage = 1;
    let totalPages = 0;
    let isLoading = false;

    function renderUsers(users) {
        const fragment = document.createDocumentFragment();

        for (const user of users) {
            const row = template.content.cloneNode(true);

            const fields = {
                username: user.username,
                name: user.name,
                email: user.email,
                role: user.role || 'none'
            };

            for (const [field, value] of Object.entries(fields)) {
                row.querySelector(
                    `[data-field="${field}"]`
                ).textContent = value;
            }

            fragment.appendChild(row);
        }

        list.replaceChildren(fragment);
        table.hidden = users.length === 0;
        emptyMessage.hidden = users.length > 0;
    }

    function updateButtons() {
        previousButton.disabled = isLoading || currentPage <= 1;
        nextButton.disabled = isLoading || currentPage >= totalPages;
    }

    async function loadPage(page) {
        if (isLoading) {
            return;
        }

        isLoading = true;
        loading.hidden = false;
        errorMessage.hidden = true;
        list.setAttribute('aria-busy', 'true');
        updateButtons();

        try {
            const parameters = new URLSearchParams({ page: String(page) });
            const response = await fetch(`/api/users?${parameters}`);

            if (!response.ok) {
                throw new Error(`Failed to load users (${response.status})`);
            }

            const payload = await response.json();

            if (!Array.isArray(payload.users) || !payload.pagination) {
                throw new Error('Unexpected users response');
            }

            renderUsers(payload.users);

            currentPage = payload.pagination.page;
            totalPages = payload.pagination.totalPages;

            pageInfo.textContent = payload.pagination.total === 0
                ? 'No users found'
                : `Page ${currentPage} of ${totalPages}`;

            pagination.hidden = false;
        } catch (error) {
            console.error('Error loading users:', error);
            errorMessage.textContent =
                'Unable to load users right now. Please try again.';
            errorMessage.hidden = false;
        } finally {
            isLoading = false;
            loading.hidden = true;
            list.setAttribute('aria-busy', 'false');
            updateButtons();
        }
    }

    previousButton.addEventListener('click', () => {
        loadPage(currentPage - 1);
    });

    nextButton.addEventListener('click', () => {
        loadPage(currentPage + 1);
    });

    loadPage(1);
}

document.addEventListener('DOMContentLoaded', initializeUsers);
