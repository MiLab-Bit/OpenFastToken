\set ON_ERROR_STOP on
-- 1) 快照（执行前）
\o /tmp/balance_audit_before_20270101.txt
select id, quota, used_quota from users where id in (1,2,11,15,24) order by id;
\o

begin;

-- 2) 追回 Freya 多退的 8,376 quota（85611 只按旧补偿的一半回冲，实际应全额）
insert into logs (user_id, created_at, type, content, username, model_name, quota,
                  prompt_tokens, completion_tokens, use_time, is_stream, channel_id, channel_name,
                  token_id, "group", ip, request_id, other, tenant_id, funding_source)
select user_id, extract(epoch from now())::bigint, type,
       '对平调整（2027-01-01）：85611 已按旧补偿 16,752 的一半回冲 8,376，实际应全额回冲，故再追回 8,376 quota（¥0.017）。修正后 Freya 收到的文本计费退款合计 67,904,791，正好等于 2 倍计费多收额。',
       username, model_name, -8376,
       0, 0, 0, false, 0, '', 0, 'default', '127.0.0.1', '', other, tenant_id, funding_source
  from logs where id = 85611;

update users set quota = quota - 8376 where id = 1;

-- 3) used_quota 按“净消耗 = 总扣费 − 所有退款（含 10-13 补偿）− 任务退款”冲平
update users set used_quota = 97319791  where id = 1;   -- 165,224,582 - 67,904,791
update users set used_quota = 13717     where id = 2;   --  27,433 - 13,716
update users set used_quota = 23470073  where id = 11;  --  46,940,146 - 23,470,073
update users set used_quota = 17238939  where id = 15;  --  34,477,877 - 17,238,938
update users set used_quota = 121190483 where id = 24;  -- 236,665,966 - 110,075,483 - 5,400,000(视频任务退款)

commit;

-- 4) 执行后快照
\o /tmp/balance_audit_after_20270101.txt
select id, quota, used_quota, round(quota::numeric/500000, 2) as balance_yuan,
       round(used_quota::numeric/500000, 2) as used_yuan
  from users where id in (1,2,11,15,24) order by id;
select max(id) as new_log_id from logs;
\o
