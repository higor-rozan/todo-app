import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import Todos from '../pages/Todos';

interface Todo {
    id: number;
    title: string;
    description: string | null;
    completed: boolean;
    created_at: string;
    updated_at: string;
}

interface Call {
    method: string;
    path: string;
    body?: Record<string, unknown>;
}

const timestamp = '2026-12-04T12:00:00Z';

function todo(id: number, title: string, completed = false, description: string | null = null): Todo {
    return { id, title, description, completed, created_at: timestamp, updated_at: timestamp };
}

function json(status: number, body?: unknown): Response {
    return new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

/** An in-memory stand-in for the `/api/todos` endpoints, with the same status codes and bodies. */
function fakeApi(initial: Todo[]) {
    let todos = [...initial];
    let nextId = 100;
    const calls: Call[] = [];

    // The page only ever calls fetch with a path string.
    const fetch = vi.fn(async (path: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
        calls.push({ method, path, body });

        if (path === '/api/todos' && method === 'GET') return json(200, todos);

        if (path === '/api/todos' && method === 'POST') {
            if (typeof body?.title !== 'string' || body.title === '') {
                return json(422, {
                    message: 'The title field is required.',
                    errors: { title: ['The title field is required.'] },
                });
            }
            const created = todo(nextId++, body.title, false, (body.description as string | null) ?? null);
            todos = [created, ...todos];
            return json(201, created);
        }

        const id = Number(/^\/api\/todos\/(\d+)$/.exec(path)?.[1]);
        const existing = todos.find((item) => item.id === id);
        if (!existing) return json(404, { message: 'Not Found' });

        if (method === 'PATCH') {
            const updated = { ...existing, ...body };
            todos = todos.map((item) => (item.id === id ? updated : item));
            return json(200, updated);
        }

        if (method === 'DELETE') {
            todos = todos.filter((item) => item.id !== id);
            return json(204);
        }

        return json(405, { message: 'Method Not Allowed' });
    });

    vi.stubGlobal('fetch', fetch);

    return { calls, fetch };
}

function writes(calls: Call[]): Call[] {
    return calls.filter((call) => call.method !== 'GET');
}

function titles(): string[] {
    return within(screen.getByRole('list'))
        .queryAllByRole<HTMLInputElement>('checkbox')
        .map((checkbox) => checkbox.labels?.[0]?.textContent ?? '');
}

async function renderLoaded() {
    render(<Todos />);
    await screen.findByText(/left$/);
}

beforeEach(() => {
    vi.unstubAllGlobals();
});

afterEach(() => {
    cleanup();
});

describe('Todos', () => {
    it('lists the todos with the number still open', async () => {
        const api = fakeApi([todo(2, 'Write report', false, 'Q4 numbers'), todo(1, 'Buy milk', true)]);

        await renderLoaded();

        expect(titles()).toEqual(['Write report', 'Buy milk']);
        expect(screen.getByText('Q4 numbers')).toBeTruthy();
        expect(screen.getByText('1 item left')).toBeTruthy();
        expect(screen.getByLabelText<HTMLInputElement>('Buy milk').checked).toBe(true);
        expect(api.calls).toEqual([{ method: 'GET', path: '/api/todos', body: undefined }]);
        expect(screen.getByRole('link', { name: 'API docs (Swagger)' }).getAttribute('href')).toBe('/api/docs');
    });

    it('keeps the add button disabled until the list has loaded', async () => {
        fakeApi([]);

        render(<Todos />);

        expect(screen.getByText('Loading…')).toBeTruthy();
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add todo' }).disabled).toBe(true);
        await screen.findByText('0 items left');
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add todo' }).disabled).toBe(false);
        expect(screen.getByText('Nothing to do yet. Add your first todo above.')).toBeTruthy();
    });

    it('offers a retry when the list fails to load', async () => {
        const api = fakeApi([todo(1, 'Buy milk')]);
        api.fetch.mockResolvedValueOnce(json(500, { message: 'Server Error' }));

        render(<Todos />);

        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('500');
        expect(screen.getByText('Your todos could not be loaded.')).toBeTruthy();
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add todo' }).disabled).toBe(true);

        fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

        await screen.findByText('1 item left');
        expect(titles()).toEqual(['Buy milk']);
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('adds a todo to the top of the list', async () => {
        const api = fakeApi([todo(1, 'Buy milk')]);
        await renderLoaded();

        fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Write report' } });
        fireEvent.change(screen.getByLabelText('Description (optional)'), { target: { value: 'Q4 numbers' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add todo' }));

        await screen.findByText('2 items left');
        expect(titles()).toEqual(['Write report', 'Buy milk']);
        expect(writes(api.calls)).toEqual([
            { method: 'POST', path: '/api/todos', body: { title: 'Write report', description: 'Q4 numbers' } },
        ]);
        expect(screen.getByLabelText<HTMLInputElement>('Title').value).toBe('');
        expect(screen.getByLabelText<HTMLTextAreaElement>('Description (optional)').value).toBe('');
    });

    it('shows the validation errors from a 422 response next to the field', async () => {
        const api = fakeApi([]);
        await renderLoaded();

        fireEvent.click(screen.getByRole('button', { name: 'Add todo' }));

        const title = screen.getByLabelText('Title');
        await waitFor(() => expect(title.getAttribute('aria-invalid')).toBe('true'));
        const message = document.getElementById(title.getAttribute('aria-describedby') ?? '');
        expect(message?.textContent).toBe('The title field is required.');
        expect(writes(api.calls)).toEqual([
            { method: 'POST', path: '/api/todos', body: { title: '', description: null } },
        ]);
        expect(titles()).toEqual([]);

        fireEvent.change(title, { target: { value: 'Buy milk' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add todo' }));

        await screen.findByText('1 item left');
        expect(title.getAttribute('aria-invalid')).toBe('false');
    });

    it('toggles a todo', async () => {
        const api = fakeApi([todo(1, 'Buy milk')]);
        await renderLoaded();

        fireEvent.click(screen.getByLabelText('Buy milk'));

        await screen.findByText('0 items left');
        expect(screen.getByLabelText<HTMLInputElement>('Buy milk').checked).toBe(true);
        expect(writes(api.calls)).toEqual([{ method: 'PATCH', path: '/api/todos/1', body: { completed: true } }]);
    });

    it('edits a todo inline', async () => {
        const api = fakeApi([todo(1, 'Buy milk', false, 'Two liters')]);
        await renderLoaded();

        fireEvent.click(screen.getByRole('button', { name: 'Edit “Buy milk”' }));
        const form = screen.getByRole('form', { name: 'Edit “Buy milk”' });
        fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Buy oat milk' } });
        fireEvent.change(within(form).getByLabelText('Description'), { target: { value: '' } });
        fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

        await screen.findByLabelText('Buy oat milk');
        expect(screen.queryByRole('form')).toBeNull();
        expect(screen.queryByText('Two liters')).toBeNull();
        expect(writes(api.calls)).toEqual([
            { method: 'PATCH', path: '/api/todos/1', body: { title: 'Buy oat milk', description: null } },
        ]);
    });

    it('deletes a todo', async () => {
        const api = fakeApi([todo(2, 'Write report'), todo(1, 'Buy milk')]);
        await renderLoaded();

        fireEvent.click(screen.getByRole('button', { name: 'Delete “Buy milk”' }));

        await waitFor(() => expect(titles()).toEqual(['Write report']));
        expect(screen.getByText('1 item left')).toBeTruthy();
        expect(writes(api.calls)).toEqual([{ method: 'DELETE', path: '/api/todos/1', body: undefined }]);
    });

    it('filters by all, active, and completed todos', async () => {
        fakeApi([todo(3, 'Write report'), todo(2, 'Buy milk', true), todo(1, 'Call mom')]);
        await renderLoaded();
        const filter = (name: string) =>
            within(screen.getByRole('group', { name: 'Filter todos' })).getByRole('button', { name });

        expect(screen.getByText('2 items left')).toBeTruthy();

        fireEvent.click(filter('Active'));
        expect(titles()).toEqual(['Write report', 'Call mom']);
        expect(filter('Active').getAttribute('aria-pressed')).toBe('true');
        expect(filter('All').getAttribute('aria-pressed')).toBe('false');

        fireEvent.click(filter('Completed'));
        expect(titles()).toEqual(['Buy milk']);

        fireEvent.click(screen.getByLabelText('Buy milk'));
        await waitFor(() => expect(screen.getByText('No todos match this filter.')).toBeTruthy());
        expect(screen.getByText('3 items left')).toBeTruthy();

        fireEvent.click(filter('All'));
        expect(titles()).toEqual(['Write report', 'Buy milk', 'Call mom']);
    });
});
