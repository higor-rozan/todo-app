use laravel::prelude::*;
use laravel::routing::resource;
use serde_json::json;

use crate::http::handlers::{openapi, todos};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    resource!(todos::{index, store, show, destroy});
    route.put("/todos/{todo}", todos::replace);
    route.patch("/todos/{todo}", todos::update);

    route.view("/docs", "api_docs");
    route.get("/docs/openapi.json", openapi::show);

    route.fallback(async || laravel::abort(404));
}
