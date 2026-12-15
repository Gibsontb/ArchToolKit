/** Exact pre-documentation RDS export bytes; SHA receipts are kept by the offline tooling. */
export const RDS_NOECHO_TEMPLATE = `{
  "AWSTemplateFormatVersion": "2010-09-09",
  "Parameters": {
    "ReviewedPassword": {
      "Type": "String",
      "NoEcho": true
    }
  },
  "Resources": {
    "Service": {
      "Type": "AWS::RDS::DBInstance",
      "DeletionPolicy": "Retain",
      "UpdateReplacePolicy": "Retain",
      "Properties": {
        "MasterUserPassword": {
          "Ref": "ReviewedPassword"
        }
      }
    }
  }
}
`;
export const RDS_DYNAMIC_TEMPLATE = `{
  "AWSTemplateFormatVersion": "2010-09-09",
  "Resources": {
    "Service": {
      "Type": "AWS::RDS::DBInstance",
      "DeletionPolicy": "Retain",
      "UpdateReplacePolicy": "Retain",
      "Properties": {
        "MasterUserPassword": "{{resolve:secretsmanager:approved-db:SecretString:password}}"
      }
    }
  }
}
`;
