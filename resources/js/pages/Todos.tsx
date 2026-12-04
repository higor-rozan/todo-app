import { type FormEvent, useEffect, useState } from 'react';

interface Todo {
    id: number;
    title: string;
    description: string | null;
    completed: boolean;
    created_at: string;
    updated_at: string;
}

type Field = 'title' | 'description' | 'completed';
type FieldErrors = Partial<Record<Field, string[]>>;
type Filter = 'all' | 'active' | 'completed';

const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Completed' },
];

class ValidationError extends Error {
    constructor(
        message: string,
        readonly errors: FieldErrors,
    ) {
        super(message);
    }
}

async function request(path: string, method = 'GET', body?: Record<string, unknown>): Promise<Response> {
    const response = await fetch(path, {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 422) {
        const failure = (await response.json()) as { message: string; errors?: FieldErrors };
        throw new ValidationError(failure.message, failure.errors ?? {});
    }

    if (!response.ok) {
        throw new Error(`The server responded with ${response.status} ${response.statusText}.`);
    }

    return response;
}

async function send(path: string, method: string, body: Record<string, unknown>): Promise<Todo> {
    const response = await request(path, method, body);

    return (await response.json()) as Todo;
}

function describe(error: unknown): string {
    return error instanceof Error ? error.message : 'Something went wrong.';
}

type Load = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'loaded' };

export default function Todos() {
    const [todos, setTodos] = useState<Todo[]>([]);
    const [load, setLoad] = useState<Load>({ status: 'loading' });
    const [attempt, setAttempt] = useState(0);
    const [filter, setFilter] = useState<Filter>('all');

    useEffect(() => {
        let ignore = false;

        request('/api/todos')
            .then((response) => response.json() as Promise<Todo[]>)
            .then((list) => {
                if (ignore) return;
                setTodos(list);
                setLoad({ status: 'loaded' });
            })
            .catch((error: unknown) => {
                if (!ignore) setLoad({ status: 'failed', message: describe(error) });
            });

        return () => {
            ignore = true;
        };
    }, [attempt]);

    const retry = () => {
        setLoad({ status: 'loading' });
        setAttempt((count) => count + 1);
    };

    const add = (todo: Todo) => setTodos((current) => [todo, ...current]);
    const replace = (todo: Todo) => setTodos((current) => current.map((item) => (item.id === todo.id ? todo : item)));
    const remove = (id: number) => setTodos((current) => current.filter((item) => item.id !== id));

    const loaded = load.status === 'loaded';
    const remaining = todos.filter((todo) => !todo.completed).length;
    const visible = todos.filter((todo) =>
        filter === 'all' ? true : filter === 'completed' ? todo.completed : !todo.completed,
    );

    return (
        <div className="min-h-screen bg-[#FDFDFC] px-4 py-10 text-[#1b1b18] sm:py-16">
            <main className="mx-auto flex w-full max-w-2xl flex-col gap-6">
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight">Todos</h1>
                        <p className="text-sm text-[#706f6c]" aria-live="polite">
                            {load.status === 'loading'
                                ? 'Loading…'
                                : load.status === 'failed'
                                  ? 'Your todos could not be loaded.'
                                  : `${remaining} ${remaining === 1 ? 'item' : 'items'} left`}
                        </p>
                    </div>
                    <a
                        href="/api/docs"
                        className="text-sm font-medium text-[#706f6c] underline decoration-[#706f6c]/30 underline-offset-4 transition hover:text-[#1b1b18] hover:decoration-[#1b1b18]"
                    >
                        API docs (Swagger)
                    </a>
                </header>

                <NewTodoForm ready={loaded} onCreated={add} />

                {load.status === 'failed' && (
                    <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                        <p>{load.message}</p>
                        <button
                            type="button"
                            onClick={retry}
                            className="rounded-md border border-red-300 bg-white px-3 py-1.5 font-medium transition hover:bg-red-100"
                        >
                            Try again
                        </button>
                    </div>
                )}

                <section aria-labelledby="todo-list-heading" className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 id="todo-list-heading" className="sr-only">
                            Your todos
                        </h2>
                        <div
                            role="group"
                            aria-label="Filter todos"
                            className="flex gap-1 rounded-lg bg-[#1b1b18]/5 p-1"
                        >
                            {filters.map(({ value, label }) => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={filter === value}
                                    onClick={() => setFilter(value)}
                                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                                        filter === value
                                            ? 'bg-white text-[#1b1b18] shadow-sm'
                                            : 'text-[#706f6c] hover:text-[#1b1b18]'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {loaded && visible.length === 0 && (
                        <p className="rounded-lg border border-dashed border-[#1b1b18]/15 px-4 py-8 text-center text-sm text-[#706f6c]">
                            {todos.length === 0
                                ? 'Nothing to do yet. Add your first todo above.'
                                : 'No todos match this filter.'}
                        </p>
                    )}

                    <ul className="flex flex-col gap-2">
                        {visible.map((todo) => (
                            <TodoItem key={todo.id} todo={todo} onChanged={replace} onDeleted={remove} />
                        ))}
                    </ul>
                </section>
            </main>
        </div>
    );
}

function NewTodoForm({ ready, onCreated }: { ready: boolean; onCreated: (todo: Todo) => void }) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [errors, setErrors] = useState<FieldErrors>({});
    const [problem, setProblem] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // Adding before the list arrives would let the initial load overwrite the new todo.
        if (!ready) return;
        setProcessing(true);
        setErrors({});
        setProblem(null);

        try {
            onCreated(await send('/api/todos', 'POST', { title, description: description.trim() || null }));
            setTitle('');
            setDescription('');
        } catch (error) {
            if (error instanceof ValidationError) setErrors(error.errors);
            else setProblem(describe(error));
        } finally {
            setProcessing(false);
        }
    };

    return (
        <form
            onSubmit={(event) => void submit(event)}
            className="flex flex-col gap-3 rounded-xl border border-[#1b1b18]/10 bg-white p-4 shadow-sm"
        >
            <TextField
                id="new-title"
                label="Title"
                value={title}
                onChange={setTitle}
                errors={errors.title}
                placeholder="What needs to be done?"
            />
            <TextField
                id="new-description"
                label="Description (optional)"
                value={description}
                onChange={setDescription}
                errors={errors.description}
                multiline
            />
            {problem && (
                <p role="alert" className="text-sm text-red-700">
                    {problem}
                </p>
            )}
            <div className="flex justify-end">
                <button
                    type="submit"
                    disabled={!ready || processing}
                    className="rounded-md bg-[#1b1b18] px-4 py-2 text-sm font-medium text-white transition hover:bg-black disabled:opacity-50"
                >
                    {processing ? 'Adding…' : 'Add todo'}
                </button>
            </div>
        </form>
    );
}

function TodoItem({
    todo,
    onChanged,
    onDeleted,
}: {
    todo: Todo;
    onChanged: (todo: Todo) => void;
    onDeleted: (id: number) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setProblem(null);

        try {
            await action();
        } catch (error) {
            setProblem(describe(error));
        } finally {
            setBusy(false);
        }
    };

    const toggle = () =>
        run(async () => onChanged(await send(`/api/todos/${todo.id}`, 'PATCH', { completed: !todo.completed })));

    const destroy = () =>
        run(async () => {
            await request(`/api/todos/${todo.id}`, 'DELETE');
            onDeleted(todo.id);
        });

    if (editing) {
        return (
            <li className="rounded-xl border border-[#1b1b18]/10 bg-white p-4 shadow-sm">
                <EditTodoForm
                    todo={todo}
                    onSaved={(saved) => {
                        onChanged(saved);
                        setEditing(false);
                    }}
                    onCancel={() => setEditing(false)}
                />
            </li>
        );
    }

    return (
        <li className="flex flex-col gap-2 rounded-xl border border-[#1b1b18]/10 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
                <input
                    id={`todo-${todo.id}`}
                    type="checkbox"
                    checked={todo.completed}
                    disabled={busy}
                    onChange={() => void toggle()}
                    className="mt-1 size-4 shrink-0 accent-[#F53003]"
                />
                <div className="min-w-0 grow">
                    <label
                        htmlFor={`todo-${todo.id}`}
                        className={`block font-medium break-words ${todo.completed ? 'text-[#706f6c] line-through' : ''}`}
                    >
                        {todo.title}
                    </label>
                    {todo.description && (
                        <p className="mt-1 text-sm break-words whitespace-pre-line text-[#706f6c]">
                            {todo.description}
                        </p>
                    )}
                </div>
                <div className="flex shrink-0 gap-1">
                    <button
                        type="button"
                        onClick={() => setEditing(true)}
                        disabled={busy}
                        aria-label={`Edit “${todo.title}”`}
                        className="rounded-md px-2 py-1 text-sm text-[#706f6c] transition hover:bg-[#1b1b18]/5 hover:text-[#1b1b18] disabled:opacity-50"
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        onClick={() => void destroy()}
                        disabled={busy}
                        aria-label={`Delete “${todo.title}”`}
                        className="rounded-md px-2 py-1 text-sm text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                    >
                        Delete
                    </button>
                </div>
            </div>
            {problem && (
                <p role="alert" className="text-sm text-red-700">
                    {problem}
                </p>
            )}
        </li>
    );
}

function EditTodoForm({
    todo,
    onSaved,
    onCancel,
}: {
    todo: Todo;
    onSaved: (todo: Todo) => void;
    onCancel: () => void;
}) {
    const [title, setTitle] = useState(todo.title);
    const [description, setDescription] = useState(todo.description ?? '');
    const [errors, setErrors] = useState<FieldErrors>({});
    const [problem, setProblem] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setProcessing(true);
        setErrors({});
        setProblem(null);

        try {
            onSaved(await send(`/api/todos/${todo.id}`, 'PATCH', { title, description: description.trim() || null }));
        } catch (error) {
            if (error instanceof ValidationError) setErrors(error.errors);
            else setProblem(describe(error));
        } finally {
            setProcessing(false);
        }
    };

    return (
        <form
            onSubmit={(event) => void submit(event)}
            className="flex flex-col gap-3"
            aria-label={`Edit “${todo.title}”`}
        >
            <TextField
                id={`edit-title-${todo.id}`}
                label="Title"
                value={title}
                onChange={setTitle}
                errors={errors.title}
                autoFocus
            />
            <TextField
                id={`edit-description-${todo.id}`}
                label="Description"
                value={description}
                onChange={setDescription}
                errors={errors.description}
                multiline
            />
            {problem && (
                <p role="alert" className="text-sm text-red-700">
                    {problem}
                </p>
            )}
            <div className="flex justify-end gap-2">
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-md px-4 py-2 text-sm font-medium text-[#706f6c] transition hover:bg-[#1b1b18]/5 hover:text-[#1b1b18]"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={processing}
                    className="rounded-md bg-[#1b1b18] px-4 py-2 text-sm font-medium text-white transition hover:bg-black disabled:opacity-50"
                >
                    {processing ? 'Saving…' : 'Save'}
                </button>
            </div>
        </form>
    );
}

function TextField({
    id,
    label,
    value,
    onChange,
    errors,
    placeholder,
    multiline = false,
    autoFocus = false,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    errors?: string[];
    placeholder?: string;
    multiline?: boolean;
    autoFocus?: boolean;
}) {
    const invalid = errors !== undefined && errors.length > 0;
    const shared = {
        id,
        value,
        placeholder,
        autoFocus,
        'aria-invalid': invalid,
        'aria-describedby': invalid ? `${id}-error` : undefined,
        className: `w-full rounded-md border bg-white px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-[#F53003]/30 ${
            invalid ? 'border-red-400' : 'border-[#1b1b18]/15 focus:border-[#1b1b18]/40'
        }`,
    };

    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-medium">
                {label}
            </label>
            {multiline ? (
                <textarea {...shared} rows={2} onChange={(event) => onChange(event.target.value)} />
            ) : (
                <input {...shared} type="text" onChange={(event) => onChange(event.target.value)} />
            )}
            {invalid && (
                <p id={`${id}-error`} className="text-sm text-red-700">
                    {errors.join(' ')}
                </p>
            )}
        </div>
    );
}
