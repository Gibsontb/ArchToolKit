const domain='11111111-2222-3333-4444-555555555555',caseId='22222222-3333-4444-5555-666666666666';
export const casesExpertNativeCases=[
 {id:'cases-domain-raw',type:'AWS::Cases::Domain',values:{cases_setup:'RAW',Name:'ReviewedCaseDomain'}},
 {id:'cases-field',type:'AWS::Cases::Field',values:{DomainId:domain,Name:'ReviewedField',Type:'Text',Attributes:'{"Text":{"IsMultiline":false}}'}},
 {id:'cases-layout',type:'AWS::Cases::Layout',values:{DomainId:domain,Name:'ReviewedLayout',Content:'{"Basic":{"TopPanel":{"Sections":[{"FieldGroup":{"Name":"Overview","Fields":[{"Id":"title"}]}}]}}}'}},
 {id:'cases-rule',type:'AWS::Cases::CaseRule',values:{DomainId:domain,Name:'ReviewedRule',Rule:'{"Required":{"DefaultValue":false,"Conditions":[]}}'}},
 {id:'cases-template',type:'AWS::Cases::Template',values:{DomainId:domain,Name:'ReviewedTemplate',Status:'Active',RequiredFields:'[{"FieldId":"title"}]',cases_template_effects_reviewed:'true'}},
 {id:'cases-record',type:'AWS::Cases::Case',values:{DomainId:domain,TemplateId:'33333333-4444-5555-6666-777777777777',Title:'Synthetic reviewed fixture',CustomerId:'arn:aws:profile:us-east-1:123456789012:domains/ReviewedProfiles/profiles/44444444-5555-6666-7777-888888888888',cases_record_effects_reviewed:'true',cases_data_handling_reference:'SYNTHETIC-DATA-DECISION'}},
 {id:'cases-comment',type:'AWS::Cases::RelatedItem',values:{DomainId:domain,CaseId:caseId,Type:'Comment',Content:'{"Comment":{"Body":"Synthetic review fixture only","ContentType":"Text/Plain"}}',cases_record_effects_reviewed:'true',cases_data_handling_reference:'SYNTHETIC-DATA-DECISION'}}
];
