// Synthetic queries stay out of retrieval text. Older maps and raw units may omit the field.
export const validEvalQueries=value=>Array.isArray(value)&&value.length===2&&value.every(q=>typeof q==='string'&&q.trim()&&!/[\r\n]/.test(q))&&value[0].trim()!==value[1].trim();
export const EVAL_QUERY_GUIDE='For each unit generate eval_queries: exactly two distinct short queries phrased as an agent\'s situation needing this knowledge, not a copied title or directive. The first is for development; the second is held back for synthetic known-item evaluation. Write them in this same reply.';
export const EVAL_QUERY_SCHEMA={type:'array',minItems:2,maxItems:2,uniqueItems:true,
  items:{type:'string',minLength:1,pattern:'^[^\\r\\n]+$'},description:'Two distinct short agent-situation queries; the second is held back for evaluation.'};
