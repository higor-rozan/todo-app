use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("todos", |table| {
            table.id();
            table.string("title");
            table.text("description").nullable();
            table.boolean("completed").default(false);
            table.timestamps();
        })
        .await
}
