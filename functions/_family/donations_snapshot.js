const SECTIONS=["donations","pledges","standingOrders","calculations"];

export async function readDonationsSheetSnapshot(env){
  if(!env.FAMILY_DB)return null;
  const state=await env.FAMILY_DB.prepare(
    "SELECT snapshot_id,source_generated_at,synced_at,row_counts_json FROM donations_sheet_sync_state WHERE state_key='active' LIMIT 1"
  ).first();
  if(!state)return null;
  const stored=await env.FAMILY_DB.prepare(
    "SELECT section,chunk_index,payload_json FROM donations_sheet_snapshot_chunks WHERE snapshot_id=? ORDER BY section,chunk_index"
  ).bind(state.snapshot_id).all();
  const grouped=Object.fromEntries(SECTIONS.map(section=>[section,[]]));
  const seen=new Set();
  for(const row of stored.results||[]){
    if(!grouped[row.section])continue;
    const chunk=JSON.parse(row.payload_json);
    if(!Array.isArray(chunk))throw new Error("INVALID_DONATIONS_SNAPSHOT_CHUNK");
    grouped[row.section].push(...chunk);
    seen.add(row.section);
  }
  if(SECTIONS.some(section=>!seen.has(section)))throw new Error("INCOMPLETE_DONATIONS_SNAPSHOT");
  return {
    ok:true,
    donations:grouped.donations,
    pledges:grouped.pledges,
    standingOrders:grouped.standingOrders,
    calculations:grouped.calculations,
    generatedAt:state.source_generated_at||state.synced_at,
    syncedAt:state.synced_at,
    rowCounts:JSON.parse(state.row_counts_json||"{}")
  };
}
