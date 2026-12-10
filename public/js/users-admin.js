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
    let availableRoles = [];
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

    function fillRoleSelect(select, selectedRole) {
        select.replaceChildren();

        for (const role of availableRoles) {
            const option = document.createElement('option');
            option.value = role;
            option.textContent = role.charAt(0).toUpperCase() + role.slice(1);
            select.appendChild(option);
        }

        if (selectedRole) {
            select.value = selectedRole;
        }
    }

    async function readErrorMessage(response, fallback) {
        try {
            const body = await response.json();
            return body.error || fallback;
        } catch {
            return fallback;
        }
    }

    function renderUsers(users) {
        const fragment = document.createDocumentFragment();

        for (const user of users) {
            const rows = template.content.cloneNode(true);
            const [userRow, editRow] = rows.querySelectorAll('tr');

            userRow.dataset.userId = user.id;

            const fields = {
                username: user.username,
                name: user.name,
                email: user.email,
                role: user.role || 'none'
            };

            for (const [field, value] of Object.entries(fields)) {
                userRow.querySelector(
                    `[data-field="${field}"]`
                ).textContent = value;
            }

            const form = editRow.querySelector('[data-role="edit-form"]');
            form.elements.name.value = user.name;
            form.elements.username.value = user.username;
            form.elements.email.value = user.email;
            fillRoleSelect(form.elements.role, user.role);

            fragment.appendChild(rows);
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
            availableRoles = payload.filters.roles;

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

    async function saveUser(userRow, form) {
        const formError = form.querySelector('[data-role="form-error"]');
        formError.hidden = true;

        const payload = {
            name: form.elements.name.value,
            username: form.elements.username.value,
            email: form.elements.email.value,
            role: form.elements.role.value
        };

        try {
            const response = await fetch(
                `/api/users/${encodeURIComponent(userRow.dataset.userId)}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                }
            );

            if (!response.ok) {
                throw new Error(await readErrorMessage(
                    response,
                    `Update failed (${response.status})`
                ));
            }

            // Reload so server-side sorting and filters stay correct.
            await loadPage(currentPage);
        } catch (error) {
            formError.textContent = error.message;
            formError.hidden = false;
        }
    }

    async function deleteUser(userRow) {
        const username =
            userRow.querySelector('[data-field="username"]').textContent;

        if (!window.confirm(
            `Delete user "${username}"? This cannot be undone.`
        )) {
            return;
        }

        try {
            const response = await fetch(
                `/api/users/${encodeURIComponent(userRow.dataset.userId)}`,
                { method: 'DELETE' }
            );

            if (!response.ok && response.status !== 204) {
                throw new Error(await readErrorMessage(
                    response,
                    `Delete failed (${response.status})`
                ));
            }

            await loadPage(currentPage);
        } catch (error) {
            errorMessage.textContent = error.message;
            errorMessage.hidden = false;
        }
    }

    list.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');

        if (!button) {
            return;
        }

        const action = button.dataset.action;

        if (action === 'edit') {
            const editRow = button.closest('tr').nextElementSibling;
            editRow.hidden = !editRow.hidden;
        } else if (action === 'cancel') {
            button.closest('tr').hidden = true;
        } else if (action === 'delete') {
            deleteUser(button.closest('tr'));
        }
    });

    list.addEventListener('submit', (event) => {
        const form = event.target.closest('[data-role="edit-form"]');

        if (!form) {
            return;
        }

        event.preventDefault();

        const editRow = form.closest('tr');
        saveUser(editRow.previousElementSibling, form);
    });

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
