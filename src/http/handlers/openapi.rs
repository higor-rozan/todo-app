use std::collections::BTreeMap;

use laravel::prelude::*;
use utoipa::openapi::OpenApi as Document;
use utoipa::{OpenApi, ToSchema};

use crate::http::handlers::todos::{self, EditTodo, NewTodo, ReplaceTodo};
use crate::models::Todo;

#[derive(OpenApi)]
#[openapi(
    info(
        title = "Todo API",
        version = "1.0.0",
        description = "Create, list, update, and delete todos.",
        license(name = "MIT", identifier = "MIT"),
    ),
    paths(todos::index, todos::store, todos::show, todos::replace, todos::update, todos::destroy),
    components(schemas(Todo, NewTodo, ReplaceTodo, EditTodo, ErrorMessage, ValidationFailed)),
    tags((name = "todos", description = "Todo items")),
)]
pub struct ApiDoc;

/// The body Laravel sends for an error without field details, such as a missing todo or a body that isn't JSON.
#[derive(ToSchema)]
pub struct ErrorMessage {
    #[schema(example = "Not Found")]
    pub message: String,
}

/// The body Laravel sends when the input fails validation.
#[derive(ToSchema)]
pub struct ValidationFailed {
    #[schema(example = "The title field is required.")]
    pub message: String,
    #[schema(example = json!({ "title": ["The title field is required."] }))]
    pub errors: BTreeMap<String, Vec<String>>,
}

pub async fn show() -> Json<Document> {
    Json(ApiDoc::openapi())
}
