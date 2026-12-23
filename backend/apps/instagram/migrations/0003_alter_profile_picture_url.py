from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("instagram", "0002_unified_login"),
    ]

    operations = [
        migrations.AlterField(
            model_name="instagramaccount",
            name="profile_picture_url",
            field=models.URLField(blank=True, max_length=1024),
        ),
    ]
