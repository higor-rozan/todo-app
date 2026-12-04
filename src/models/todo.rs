use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use utoipa::ToSchema;

#[model]
#[derive(ToSchema)]
pub struct Todo {
    pub id: u64,
    #[schema(max_length = 255)]
    pub title: String,
    #[schema(required = true)]
    pub description: Option<String>,
    #[default]
    pub completed: bool,
    #[schema(value_type = String, format = DateTime)]
    pub created_at: Timestamp,
    #[schema(value_type = String, format = DateTime)]
    pub updated_at: Timestamp,
}

#[factory(Todo)]
pub struct TodoFactory;

impl TodoFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Todo> {
        create!(Todo {
            title: fake.sentence(),
            description: fake.paragraph(),
        })
    }

    pub fn completed(self) -> Self {
        self.state(|todo, _| todo.completed(true))
    }
}
