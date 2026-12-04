use std::collections::BTreeSet;

use app::models::Todo;
use laravel::testing::prelude::*;
use serde_json::Value;

#[laravel::test]
async fn the_openapi_document_describes_the_todo_endpoints(app: Application) {
    let response = app.get("/api/docs/openapi.json").await;
    response.assert_ok();

    let document = response.json();
    let operations = |path: &str| -> BTreeSet<String> {
        document["paths"][path]
            .as_object()
            .map(|item| item.keys().cloned().collect())
            .unwrap_or_default()
    };

    assert_eq!(operations("/api/todos"), BTreeSet::from(["get".into(), "post".into()]));
    assert_eq!(
        operations("/api/todos/{todo}"),
        BTreeSet::from(["get".into(), "put".into(), "patch".into(), "delete".into()]),
    );
    assert_eq!(
        document["paths"]["/api/todos"]["get"]["parameters"][0]["name"],
        "completed"
    );
}

#[laravel::test]
async fn the_todo_schema_matches_the_api_response(app: Application) {
    let created = app.post("/api/todos").json(json!({ "title": "Buy milk" })).await;
    let docs = app.get("/api/docs/openapi.json").await;

    let schema = &docs.json()["components"]["schemas"]["Todo"];
    let documented: BTreeSet<String> = schema["properties"].as_object().unwrap().keys().cloned().collect();
    let required: BTreeSet<String> = schema["required"]
        .as_array()
        .unwrap()
        .iter()
        .map(|key| key.as_str().unwrap().to_owned())
        .collect();
    let returned: BTreeSet<String> = created.json().as_object().unwrap().keys().cloned().collect();

    assert_eq!(documented, returned);
    assert_eq!(required, returned);
}

#[laravel::test]
async fn the_swagger_ui_loads_the_openapi_document(app: Application) {
    app.get("/api/docs")
        .await
        .assert_ok()
        .assert_header_contains("content-type", "text/html")
        .assert_see_html("https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js")
        .assert_see_html("/api/docs/openapi.json");
}

fn keys(value: &Value) -> BTreeSet<String> {
    match value {
        Value::Object(object) => object.keys().cloned().collect(),
        Value::Array(items) => items.iter().map(|item| item.as_str().unwrap().to_owned()).collect(),
        _ => BTreeSet::new(),
    }
}

#[laravel::test]
async fn the_request_bodies_list_their_required_fields(app: Application) {
    let document = app.get("/api/docs/openapi.json").await.json();
    let required = |operation: &str, method: &str| {
        let reference =
            document["paths"][operation][method]["requestBody"]["content"]["application/json"]["schema"]["$ref"]
                .as_str()
                .unwrap()
                .to_owned();
        let name = reference.trim_start_matches("#/components/schemas/").to_owned();
        (
            name.clone(),
            keys(&document["components"]["schemas"][name.as_str()]["required"]),
        )
    };

    assert_eq!(
        required("/api/todos", "post"),
        ("NewTodo".into(), BTreeSet::from(["title".into()]))
    );
    assert_eq!(
        required("/api/todos/{todo}", "put"),
        (
            "ReplaceTodo".into(),
            BTreeSet::from(["title".into(), "completed".into()])
        ),
    );
    assert_eq!(
        required("/api/todos/{todo}", "patch"),
        ("EditTodo".into(), BTreeSet::new())
    );
}

#[laravel::test]
async fn the_error_schemas_match_the_api_responses(app: Application) -> laravel::Result<()> {
    let document = app.get("/api/docs/openapi.json").await.json();
    let schemas = &document["components"]["schemas"];

    let invalid = app
        .post("/api/todos")
        .json(json!({}))
        .await
        .assert_unprocessable()
        .json();
    let documented = &schemas["ValidationFailed"];
    assert_eq!(keys(&invalid), keys(&documented["properties"]));
    assert_eq!(keys(&invalid), keys(&documented["required"]));
    assert_eq!(
        documented["properties"]["errors"]["additionalProperties"]["items"]["type"],
        "string"
    );
    for messages in invalid["errors"].as_object().unwrap().values() {
        assert!(messages.as_array().unwrap().iter().all(Value::is_string));
    }

    let malformed = app
        .post("/api/todos")
        .header("content-type", "application/json")
        .body("{")
        .await
        .assert_status(400)
        .json();
    let todo = Todo::factory().create().await?;
    let missing = app
        .get(format!("/api/todos/{}", todo.id + 1))
        .await
        .assert_not_found()
        .json();
    for body in [&malformed, &missing] {
        assert_eq!(keys(body), keys(&schemas["ErrorMessage"]["properties"]));
        assert_eq!(keys(body), keys(&schemas["ErrorMessage"]["required"]));
    }

    for (operation, method) in [
        ("/api/todos", "post"),
        ("/api/todos/{todo}", "put"),
        ("/api/todos/{todo}", "patch"),
    ] {
        assert_eq!(
            document["paths"][operation][method]["responses"]["400"]["content"]["application/json"]["schema"]["$ref"],
            "#/components/schemas/ErrorMessage",
            "{method} {operation} documents the 400 response",
        );
    }

    Ok(())
}
