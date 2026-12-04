use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;
use utoipa::ToSchema;

use crate::http::handlers::openapi::{ErrorMessage, ValidationFailed};
use crate::models::Todo;

#[laravel::query]
pub struct TodoFilters {
    pub completed: Option<bool>,
}

#[laravel::input(fills = Todo)]
#[validate(anyone)]
#[derive(ToSchema)]
pub struct NewTodo {
    #[validate(required, max_length(255))]
    #[schema(max_length = 255)]
    pub title: String,
    pub description: Option<String>,
    #[serde(default)]
    pub completed: bool,
}

#[laravel::input(fills = Todo)]
#[validate(anyone)]
#[derive(ToSchema)]
pub struct ReplaceTodo {
    #[validate(required, max_length(255))]
    #[schema(max_length = 255)]
    pub title: String,
    pub description: Option<String>,
    #[validate(required)]
    pub completed: bool,
}

#[laravel::input(fills = Todo)]
#[validate(anyone)]
#[derive(ToSchema)]
pub struct EditTodo {
    #[validate(required, max_length(255))]
    #[schema(value_type = String, max_length = 255)]
    pub title: Sometimes<String>,
    #[schema(value_type = Option<String>)]
    pub description: Sometimes<Option<String>>,
    #[schema(value_type = bool)]
    pub completed: Sometimes<bool>,
}

#[utoipa::path(
    get,
    path = "/api/todos",
    operation_id = "listTodos",
    tag = "todos",
    summary = "List todos, newest first",
    params(("completed" = Option<bool>, Query, description = "Only completed (`true`) or open (`false`) todos")),
    responses((status = 200, description = "The todos", body = [Todo])),
)]
pub async fn index(Query(filters): Query<TodoFilters>) -> laravel::Result<Json<Vec<Todo>>> {
    let mut todos = Todo::query().latest(Todo::created_at).order_by(Todo::id.desc());

    if let Some(completed) = filters.completed {
        todos = todos.filter(Todo::completed.eq(completed));
    }

    Ok(Json(todos.get().await?))
}

#[utoipa::path(
    post,
    path = "/api/todos",
    operation_id = "createTodo",
    tag = "todos",
    summary = "Create a todo",
    request_body = NewTodo,
    responses(
        (status = 201, description = "The created todo", body = Todo),
        (status = 400, description = "The body is not valid JSON", body = ErrorMessage, example = json!({ "message": "Invalid JSON body: EOF while parsing an object at line 1 column 1" })),
        (status = 422, description = "Invalid input", body = ValidationFailed),
    ),
)]
pub async fn store(Valid(input): Valid<NewTodo>) -> laravel::Result<Created<Todo>> {
    let todo = create!(Todo { ..input }).await?;

    Ok(Created(todo))
}

#[utoipa::path(
    get,
    path = "/api/todos/{todo}",
    operation_id = "showTodo",
    tag = "todos",
    summary = "Show a todo",
    params(("todo" = u64, Path, description = "The todo's ID")),
    responses(
        (status = 200, description = "The todo", body = Todo),
        (status = 404, description = "No todo has this ID", body = ErrorMessage, example = json!({ "message": "Not Found" })),
    ),
)]
pub async fn show(todo: Todo) -> Json<Todo> {
    Json(todo)
}

#[utoipa::path(
    put,
    path = "/api/todos/{todo}",
    operation_id = "replaceTodo",
    tag = "todos",
    summary = "Replace a todo",
    description = "Replaces every writable field. An omitted `description` is cleared.",
    params(("todo" = u64, Path, description = "The todo's ID")),
    request_body = ReplaceTodo,
    responses(
        (status = 200, description = "The replaced todo", body = Todo),
        (status = 404, description = "No todo has this ID", body = ErrorMessage, example = json!({ "message": "Not Found" })),
        (status = 400, description = "The body is not valid JSON", body = ErrorMessage, example = json!({ "message": "Invalid JSON body: EOF while parsing an object at line 1 column 1" })),
        (status = 422, description = "Invalid input", body = ValidationFailed),
    ),
)]
pub async fn replace(mut todo: Todo, Valid(input): Valid<ReplaceTodo>) -> laravel::Result<Json<Todo>> {
    update!(todo { ..input }).await?;

    Ok(Json(todo))
}

#[utoipa::path(
    patch,
    path = "/api/todos/{todo}",
    operation_id = "updateTodo",
    tag = "todos",
    summary = "Update some of a todo's fields",
    description = "Only the fields sent are changed. Send `description: null` to clear it.",
    params(("todo" = u64, Path, description = "The todo's ID")),
    request_body = EditTodo,
    responses(
        (status = 200, description = "The updated todo", body = Todo),
        (status = 404, description = "No todo has this ID", body = ErrorMessage, example = json!({ "message": "Not Found" })),
        (status = 400, description = "The body is not valid JSON", body = ErrorMessage, example = json!({ "message": "Invalid JSON body: EOF while parsing an object at line 1 column 1" })),
        (status = 422, description = "Invalid input", body = ValidationFailed),
    ),
)]
pub async fn update(mut todo: Todo, Valid(input): Valid<EditTodo>) -> laravel::Result<Json<Todo>> {
    update!(todo { ..input }).await?;

    Ok(Json(todo))
}

#[utoipa::path(
    delete,
    path = "/api/todos/{todo}",
    operation_id = "deleteTodo",
    tag = "todos",
    summary = "Delete a todo",
    params(("todo" = u64, Path, description = "The todo's ID")),
    responses(
        (status = 204, description = "The todo was deleted"),
        (status = 404, description = "No todo has this ID", body = ErrorMessage, example = json!({ "message": "Not Found" })),
    ),
)]
pub async fn destroy(todo: Todo) -> laravel::Result<NoContent> {
    todo.delete().await?;

    Ok(NoContent)
}
