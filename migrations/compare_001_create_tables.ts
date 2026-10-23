import type { Kysely } from 'kysely'
import { sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('compare_topics')
    .addColumn('id', 'uuid', col => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('name', 'text', col => col.notNull())
    .addColumn('summary_md', 'text')
    .addColumn('created_by', 'uuid', col => col.notNull().references('users.id').onDelete('restrict'))
    .addColumn('created_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .execute()

  await db.schema
    .createTable('compare_options')
    .addColumn('id', 'uuid', col => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('topic_id', 'uuid', col => col.notNull().references('compare_topics.id').onDelete('cascade'))
    .addColumn('name', 'text', col => col.notNull())
    .addColumn('url', 'text')
    .addColumn('summary_md', 'text')
    .addColumn('position', 'integer', col => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .execute()
  await db.schema.createIndex('compare_options_topic_idx').on('compare_options').column('topic_id').execute()

  await db.schema
    .createTable('compare_questions')
    .addColumn('id', 'uuid', col => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('topic_id', 'uuid', col => col.notNull().references('compare_topics.id').onDelete('cascade'))
    .addColumn('question', 'text', col => col.notNull())
    .addColumn('detail_md', 'text')
    .addColumn('position', 'integer', col => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .execute()
  await db.schema.createIndex('compare_questions_topic_idx').on('compare_questions').column('topic_id').execute()

  await db.schema
    .createTable('compare_answers')
    .addColumn('id', 'uuid', col => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('topic_id', 'uuid', col => col.notNull().references('compare_topics.id').onDelete('cascade'))
    .addColumn('question_id', 'uuid', col => col.notNull().references('compare_questions.id').onDelete('cascade'))
    .addColumn('option_id', 'uuid', col => col.notNull().references('compare_options.id').onDelete('cascade'))
    .addColumn('answer_md', 'text')
    .addColumn('verdict', 'text')
    .addColumn('notes_md', 'text')
    .addColumn('updated_by', 'uuid', col => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('compare_answers_cell_unique', ['question_id', 'option_id'])
    .execute()
  await db.schema.createIndex('compare_answers_topic_idx').on('compare_answers').column('topic_id').execute()

  await db.schema
    .createTable('compare_scenarios')
    .addColumn('id', 'uuid', col => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('topic_id', 'uuid', col => col.notNull().references('compare_topics.id').onDelete('cascade'))
    .addColumn('name', 'text', col => col.notNull())
    .addColumn('description_md', 'text')
    .addColumn('recommended_option_id', 'uuid', col => col.references('compare_options.id').onDelete('set null'))
    .addColumn('rationale_md', 'text')
    .addColumn('position', 'integer', col => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', col => col.notNull().defaultTo(sql`now()`))
    .execute()
  await db.schema.createIndex('compare_scenarios_topic_idx').on('compare_scenarios').column('topic_id').execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of ['compare_scenarios', 'compare_answers', 'compare_questions', 'compare_options', 'compare_topics']) {
    await db.schema.dropTable(t).ifExists().execute()
  }
}
