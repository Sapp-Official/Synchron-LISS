CREATE TABLE IF NOT EXISTS "teachers" (
  "teacher_id" text PRIMARY KEY NOT NULL,
  "code" text DEFAULT '' NOT NULL,
  "display_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "student_identities" (
  "student_id_hash" text PRIMARY KEY NOT NULL,
  "email_hash" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_identity_email_idx" ON "student_identities" ("email_hash");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "class_memberships" (
  "student_id_hash" text NOT NULL,
  "class_code" text NOT NULL,
  CONSTRAINT "class_memberships_student_id_hash_class_code_pk" PRIMARY KEY("student_id_hash", "class_code")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "class_membership_class_idx" ON "class_memberships" ("class_code");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "liss_classes" (
  "class_code" text PRIMARY KEY NOT NULL,
  "class_name" text DEFAULT '' NOT NULL,
  "subject_code" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "timetable_lessons" (
  "class_code" text NOT NULL,
  "day" integer NOT NULL,
  "period" text NOT NULL,
  "start_time" text,
  "end_time" text,
  "room" text,
  "teacher_id" text,
  CONSTRAINT "timetable_lessons_class_code_day_period_pk" PRIMARY KEY("class_code", "day", "period")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "timetable_lesson_class_idx" ON "timetable_lessons" ("class_code");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "daily_variations" (
  "date" text NOT NULL,
  "period" text NOT NULL,
  "class_code" text NOT NULL,
  "room" text,
  "teacher_id" text,
  "replacing" text,
  CONSTRAINT "daily_variations_date_period_class_code_pk" PRIMARY KEY("date", "period", "class_code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "liss_bell_times" ("id" text PRIMARY KEY NOT NULL, "data" jsonb NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "liss_calendar" ("id" text PRIMARY KEY NOT NULL, "data" jsonb NOT NULL);
