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
    const filterForm = document.getElementById('user-filters');
    const roleFilter = document.getElementById('role-filter');
    const keywordSearch = document.getElementById('user-keyword-search');

    let activeFilters = {
        role: 'all',
        search: ''
    };
    let currentPage = 1;
    let totalPages = 0;
    let isLoading = false;

    function populateRoleFilter(roles, selectedValue) {
        // Keep the first option: All Roles.
        roleFilter.replaceChildren(roleFilter.options[0]);

        for (const role of roles) {
            const option = document.createElement('option');
            option.value = role;
            option.textContent = role.charAt(0).toUpperCase() + role.slice(1);
            roleFilter.appendChild(option);
        }

        roleFilter.value = selectedValue;
    }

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

        for (const control of filterForm.elements) {
            control.disabled = isLoading;
        }
    }

    async function loadPage(page, filters = activeFilters) {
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

            if (filters.role !== 'all') {
                parameters.set('role', filters.role);
            }

            if (filters.search) {
                parameters.set('search', filters.search);
            }

            const response = await fetch(`/api/users?${parameters}`);

            if (!response.ok) {
                throw new Error(`Failed to load users (${response.status})`);
            }

            const payload = await response.json();

            if (!Array.isArray(payload.users)
                || !payload.pagination
                || !Array.isArray(payload.filters?.roles)
                || !payload.query) {
                throw new Error('Unexpected users response');
            }

            activeFilters = { ...payload.query };

            populateRoleFilter(payload.filters.roles, activeFilters.role);
            keywordSearch.value = activeFilters.search;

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

    function applyFilters() {
        loadPage(1, {
            role: roleFilter.value,
            search: keywordSearch.value.trim()
        });
    }

    filterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        applyFilters();
    });

    roleFilter.addEventListener('change', applyFilters);

    loadPage(1);
}

document.addEventListener('DOMContentLoaded', initializeUsers);
