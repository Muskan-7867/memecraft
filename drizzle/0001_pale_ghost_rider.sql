CREATE TABLE "template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"image_url" text NOT NULL,
	"width" integer,
	"height" integer,
	"box_count" integer DEFAULT 2 NOT NULL,
	"source" text DEFAULT 'custom' NOT NULL,
	"source_template_id" text,
	"category_id" uuid,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_slug_unique" UNIQUE("slug"),
	CONSTRAINT "template_source_external_unique" UNIQUE("source","source_template_id")
);
--> statement-breakpoint
CREATE TABLE "favorite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorite_user_template_unique" UNIQUE("user_id","template_id")
);
--> statement-breakpoint
CREATE TABLE "generated_meme" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text DEFAULT 'Untitled meme' NOT NULL,
	"template_id" uuid,
	"image_url" text NOT NULL,
	"canvas_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_view" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite" ADD CONSTRAINT "favorite_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite" ADD CONSTRAINT "favorite_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_meme" ADD CONSTRAINT "generated_meme_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_meme" ADD CONSTRAINT "generated_meme_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_view" ADD CONSTRAINT "template_view_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_category_idx" ON "template" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "template_active_featured_idx" ON "template" USING btree ("is_active","is_featured");--> statement-breakpoint
CREATE INDEX "template_usage_idx" ON "template" USING btree ("usage_count");--> statement-breakpoint
CREATE INDEX "template_created_idx" ON "template" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "generated_meme_user_created_idx" ON "generated_meme" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "generated_meme_template_idx" ON "generated_meme" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "template_view_template_created_idx" ON "template_view" USING btree ("template_id","created_at");