/** Historical shared vault/role/lock/DR IR snapshot before correcting plan/assignment semantics. */
export const AWS_BACKUP_LEGACY_SHARED_BASELINE=[
  {
    "id": 0,
    "values": {
      "tiers": "gold | 4h | 35 | yes | yes\nsilver | 12h | 14 | no | no\nbronze | 24h | 7 | no | no",
      "dr_region": "",
      "landing_zone_source": "variables"
    },
    "preservedSharedBlocks": [
      {
        "address": "aws_backup_vault.primary",
        "text": "resource \"aws_backup_vault\" \"primary\" {\n  name        = length(\"${var.landing_zone.prefix}-backup\") <= 50 ? \"${var.landing_zone.prefix}-backup\" : format(\"%s-%s\", substr(\"${var.landing_zone.prefix}-backup\", 0, 41), substr(sha256(\"${var.landing_zone.prefix}-backup\"), 0, 8))\n  kms_key_arn = var.landing_zone.kms_key_id\n}"
      },
      {
        "address": "aws_backup_vault_lock_configuration.primary",
        "text": "# Vault Lock: after the three-day grace period the lock cannot be removed, by anyone.\nresource \"aws_backup_vault_lock_configuration\" \"primary\" {\n  backup_vault_name   = aws_backup_vault.primary.name\n  min_retention_days  = 1\n  max_retention_days  = 35\n  changeable_for_days = 3\n}"
      },
      {
        "address": "aws_iam_role.backup",
        "text": "resource \"aws_iam_role\" \"backup\" {\n  name               = \"${var.landing_zone.prefix}-backup\"\n  assume_role_policy = jsonencode({\n    Version = \"2012-10-17\"\n    Statement = [\n      {\n        Effect = \"Allow\"\n        Principal = {\n          Service = \"backup.amazonaws.com\"\n        }\n        Action = \"sts:AssumeRole\"\n      },\n    ]\n  })\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup\"\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup_restore",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup_restore\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForRestores\"\n}"
      }
    ]
  },
  {
    "id": 1,
    "values": {
      "tiers": "gold | 4h | 35 | yes | yes\nsilver | 12h | 14 | no | no\nbronze | 24h | 7 | no | no",
      "dr_region": "us-west-2",
      "landing_zone_source": "variables"
    },
    "preservedSharedBlocks": [
      {
        "address": "aws_backup_vault.primary",
        "text": "resource \"aws_backup_vault\" \"primary\" {\n  name        = length(\"${var.landing_zone.prefix}-backup\") <= 50 ? \"${var.landing_zone.prefix}-backup\" : format(\"%s-%s\", substr(\"${var.landing_zone.prefix}-backup\", 0, 41), substr(sha256(\"${var.landing_zone.prefix}-backup\"), 0, 8))\n  kms_key_arn = var.landing_zone.kms_key_id\n}"
      },
      {
        "address": "aws_backup_vault_lock_configuration.primary",
        "text": "# Vault Lock: after the three-day grace period the lock cannot be removed, by anyone.\nresource \"aws_backup_vault_lock_configuration\" \"primary\" {\n  backup_vault_name   = aws_backup_vault.primary.name\n  min_retention_days  = 1\n  max_retention_days  = 35\n  changeable_for_days = 3\n}"
      },
      {
        "address": "aws_backup_vault.dr",
        "text": "resource \"aws_backup_vault\" \"dr\" {\n  provider = aws.dr\n  name     = length(\"${var.landing_zone.prefix}-backup-dr\") <= 50 ? \"${var.landing_zone.prefix}-backup-dr\" : format(\"%s-%s\", substr(\"${var.landing_zone.prefix}-backup-dr\", 0, 41), substr(sha256(\"${var.landing_zone.prefix}-backup-dr\"), 0, 8))\n}"
      },
      {
        "address": "aws_iam_role.backup",
        "text": "resource \"aws_iam_role\" \"backup\" {\n  name               = \"${var.landing_zone.prefix}-backup\"\n  assume_role_policy = jsonencode({\n    Version = \"2012-10-17\"\n    Statement = [\n      {\n        Effect = \"Allow\"\n        Principal = {\n          Service = \"backup.amazonaws.com\"\n        }\n        Action = \"sts:AssumeRole\"\n      },\n    ]\n  })\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup\"\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup_restore",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup_restore\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForRestores\"\n}"
      }
    ]
  },
  {
    "id": 2,
    "values": {
      "tiers": "Tier | Frequency | Retention days | Copy to DR region | Immutable\ngold | 4h | 35 | yes | yes",
      "dr_region": "",
      "landing_zone_source": "variables"
    },
    "preservedSharedBlocks": [
      {
        "address": "aws_backup_vault.primary",
        "text": "resource \"aws_backup_vault\" \"primary\" {\n  name        = length(\"${var.landing_zone.prefix}-backup\") <= 50 ? \"${var.landing_zone.prefix}-backup\" : format(\"%s-%s\", substr(\"${var.landing_zone.prefix}-backup\", 0, 41), substr(sha256(\"${var.landing_zone.prefix}-backup\"), 0, 8))\n  kms_key_arn = var.landing_zone.kms_key_id\n}"
      },
      {
        "address": "aws_backup_vault_lock_configuration.primary",
        "text": "# Vault Lock: after the three-day grace period the lock cannot be removed, by anyone.\nresource \"aws_backup_vault_lock_configuration\" \"primary\" {\n  backup_vault_name   = aws_backup_vault.primary.name\n  min_retention_days  = 1\n  max_retention_days  = 35\n  changeable_for_days = 3\n}"
      },
      {
        "address": "aws_iam_role.backup",
        "text": "resource \"aws_iam_role\" \"backup\" {\n  name               = \"${var.landing_zone.prefix}-backup\"\n  assume_role_policy = jsonencode({\n    Version = \"2012-10-17\"\n    Statement = [\n      {\n        Effect = \"Allow\"\n        Principal = {\n          Service = \"backup.amazonaws.com\"\n        }\n        Action = \"sts:AssumeRole\"\n      },\n    ]\n  })\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup\"\n}"
      },
      {
        "address": "aws_iam_role_policy_attachment.backup_restore",
        "text": "resource \"aws_iam_role_policy_attachment\" \"backup_restore\" {\n  role       = aws_iam_role.backup.name\n  policy_arn = \"arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForRestores\"\n}"
      }
    ]
  }
] as const;
