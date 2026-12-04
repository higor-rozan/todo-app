use app::models::Todo;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn todos_are_listed_newest_first(app: Application) -> laravel::Result<()> {
    let older = create!(Todo::factory() { title: "Older" }).await?;
    app.travel(1.hours());
    let newer = create!(Todo::factory() { title: "Newer" }).await?;

    app.get("/api/todos")
        .await
        .assert_ok()
        .assert_json_count(2)
        .assert_json(json!([
            { "id": newer.id, "title": "Newer" },
            { "id": older.id, "title": "Older" },
        ]));

    Ok(())
}

#[laravel::test]
async fn todos_can_be_filtered_by_completion(app: Application) -> laravel::Result<()> {
    let done = Todo::factory().completed().create().await?;
    let open = Todo::factory().create().await?;

    app.get("/api/todos?completed=true")
        .await
        .assert_ok()
        .assert_json_count(1)
        .assert_json_path("0.id", done.id);

    app.get("/api/todos?completed=false")
        .await
        .assert_ok()
        .assert_json_count(1)
        .assert_json_path("0.id", open.id);

    app.get("/api/todos?completed=maybe")
        .await
        .assert_ok()
        .assert_json_count(2);

    Ok(())
}

#[laravel::test]
async fn a_todo_can_be_created(app: Application) {
    app.post("/api/todos")
        .json(json!({ "title": "Buy milk", "description": "Two liters" }))
        .await
        .assert_created()
        .assert_json(json!({ "title": "Buy milk", "description": "Two liters", "completed": false }))
        .assert_json_path_where("id", |id: u64| id > 0);

    app.assert_database_has(
        "todos",
        json!({ "title": "Buy milk", "description": "Two liters", "completed": false }),
    )
    .await;
}

#[laravel::test]
async fn creating_a_todo_ignores_fields_it_does_not_declare(app: Application) {
    let response = app
        .post("/api/todos")
        .json(json!({ "title": "Buy milk", "completed": true, "created_at": "2000-01-01T00:00:00Z" }))
        .await;

    response
        .assert_created()
        .assert_json(json!({ "title": "Buy milk", "description": null, "completed": true }))
        .assert_json_path_where("created_at", |created_at: String| !created_at.starts_with("2000"));
}

#[laravel::test]
async fn creating_a_todo_requires_a_short_enough_title(app: Application) {
    app.post("/api/todos")
        .json(json!({ "description": "No title" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["title"]);

    app.post("/api/todos")
        .json(json!({ "title": "a".repeat(256) }))
        .await
        .assert_unprocessable()
        .assert_invalid_messages(&[("title", "255")]);

    app.assert_database_empty("todos").await;
}

#[laravel::test]
async fn a_todo_can_be_shown(app: Application) -> laravel::Result<()> {
    let todo = Todo::factory().create().await?;

    app.get(format!("/api/todos/{}", todo.id))
        .await
        .assert_ok()
        .assert_json(json!({ "id": todo.id, "title": todo.title, "description": todo.description }));

    Ok(())
}

#[laravel::test]
async fn missing_todos_are_not_found(app: Application) -> laravel::Result<()> {
    let todo = Todo::factory().create().await?;
    let missing = format!("/api/todos/{}", todo.id + 1);

    app.get(&missing).await.assert_not_found();
    app.put(&missing)
        .json(json!({ "title": "x", "completed": false }))
        .await
        .assert_not_found();
    app.patch(&missing)
        .json(json!({ "completed": true }))
        .await
        .assert_not_found();
    app.delete(&missing).await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn a_todo_can_be_replaced(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo::factory() { description: "Old notes" }).await?;

    app.put(format!("/api/todos/{}", todo.id))
        .json(json!({ "title": "Replaced", "completed": true }))
        .await
        .assert_ok()
        .assert_json(json!({ "id": todo.id, "title": "Replaced", "description": null, "completed": true }));

    let todo = Todo::find_or_fail(todo.id).await?;
    assert_eq!(todo.title, "Replaced");
    assert_eq!(todo.description, None);
    assert!(todo.completed);

    Ok(())
}

#[laravel::test]
async fn replacing_a_todo_keeps_a_supplied_description(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo::factory() { description: "Old notes" }).await?;

    app.put(format!("/api/todos/{}", todo.id))
        .json(json!({ "title": "Replaced", "description": "New notes", "completed": false }))
        .await
        .assert_ok()
        .assert_json(json!({ "title": "Replaced", "description": "New notes", "completed": false }));

    assert_eq!(
        Todo::find_or_fail(todo.id).await?.description.as_deref(),
        Some("New notes")
    );

    Ok(())
}

#[laravel::test]
async fn replacing_a_todo_requires_every_field(app: Application) -> laravel::Result<()> {
    let todo = Todo::factory().create().await?;

    app.put(format!("/api/todos/{}", todo.id))
        .json(json!({ "description": "Only notes" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["title", "completed"]);

    Ok(())
}

#[laravel::test]
async fn patching_a_todo_changes_only_the_fields_sent(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo::factory() { title: "Keep me", description: "Keep notes" }).await?;
    let url = format!("/api/todos/{}", todo.id);

    app.patch(&url)
        .json(json!({ "completed": true }))
        .await
        .assert_ok()
        .assert_json(json!({ "title": "Keep me", "description": "Keep notes", "completed": true }));

    app.patch(&url)
        .json(json!({ "description": null }))
        .await
        .assert_ok()
        .assert_json(json!({ "title": "Keep me", "description": null, "completed": true }));

    let todo = Todo::find_or_fail(todo.id).await?;
    assert_eq!(todo.title, "Keep me");
    assert_eq!(todo.description, None);
    assert!(todo.completed);

    Ok(())
}

#[laravel::test]
async fn patching_a_todo_with_no_fields_changes_nothing(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo::factory() { title: "Keep me", description: "Keep notes" }).await?;

    app.patch(format!("/api/todos/{}", todo.id))
        .json(json!({}))
        .await
        .assert_ok()
        .assert_json(json!({ "id": todo.id, "title": "Keep me", "description": "Keep notes", "completed": false }));

    let unchanged = Todo::find_or_fail(todo.id).await?;
    assert_eq!(unchanged.title, "Keep me");
    assert_eq!(unchanged.description.as_deref(), Some("Keep notes"));
    assert!(!unchanged.completed);

    Ok(())
}

#[laravel::test]
async fn malformed_json_is_a_bad_request(app: Application) -> laravel::Result<()> {
    let todo = Todo::factory().create().await?;
    let url = format!("/api/todos/{}", todo.id);

    for response in [
        app.post("/api/todos")
            .header("content-type", "application/json")
            .body("{")
            .await,
        app.put(&url).header("content-type", "application/json").body("{").await,
        app.patch(&url)
            .header("content-type", "application/json")
            .body("{")
            .await,
    ] {
        response
            .assert_status(400)
            .assert_json_path_where("message", |message: String| message.starts_with("Invalid JSON body"));
    }

    assert_eq!(Todo::find_or_fail(todo.id).await?.title, todo.title);

    Ok(())
}

#[laravel::test]
async fn patching_a_todo_rejects_an_empty_title(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo::factory() { title: "Keep me" }).await?;

    app.patch(format!("/api/todos/{}", todo.id))
        .json(json!({ "title": null }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["title"]);

    assert_eq!(Todo::find_or_fail(todo.id).await?.title, "Keep me");

    Ok(())
}

#[laravel::test]
async fn a_todo_can_be_deleted(app: Application) -> laravel::Result<()> {
    let todo = Todo::factory().create().await?;

    app.delete(format!("/api/todos/{}", todo.id)).await.assert_no_content();

    app.assert_model_missing(&todo).await;

    Ok(())
}
