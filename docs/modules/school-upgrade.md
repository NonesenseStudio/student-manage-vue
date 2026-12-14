# 教学管理升级与回退

## 上线前核对

1. 确认数据库与环境。停止旧版本写入，备份数据库、对应应用版本和密钥配置，在隔离库验证备份可恢复，限制备份访问。先在副本试跑并核对师生人数、任课、成绩和角色授权。
2. 检查自定义菜单是否占用 `/school/assignment`、`/school/timetable`、`/school/exam`、`/school/score`、`/school/audit` 或对应名称。旧 `/teaching` 路径继续管理科目。新增入口默认给管理员，已配置的非管理员角色需重新核对。全校教学维护、成绩与操作日志额外检查管理员身份。
3. 在仓库根目录执行 `pnpm --dir apps/api exec wrangler d1 migrations apply DB --local` 只升级本地开发库。生产迁移与部署见 README。应用与数据库需同步升级，旧客户端需刷新并重新登录。
4. 核对 `PRAGMA foreign_key_check`、历史成绩条数与原班级，抽查已转班和停用学生。旧考试有科目时进入录入中，原有成绩优先保留原班级，缺少实际参考名单的部分按迁移时所有未归档班级补齐，可能包括未参加该次考试的学生。**对历史考试完成核对前请勿发布**。旧考试无科目时保留草稿。新考试开始时按所选班级建名单，含班级中的停用账号。
5. 核对以下旧关联，按实际学年、学期和科目配置缺少的任课。旧表只作留存，系统不推断科目。

```sql
SELECT t.name AS teacher, c.name AS class_name
FROM teaching_assignments old
JOIN teachers t ON t.user_id=old.teacher_id
JOIN classes c ON c.id=old.class_id
WHERE c.archived_year IS NULL AND NOT EXISTS (
  SELECT 1 FROM course_assignments a
  WHERE a.teacher_id=old.teacher_id AND a.class_id=old.class_id
    AND a.academic_year=(SELECT academic_year FROM school_settings WHERE id=1)
);
```

6. 按演示清单验证各身份可见范围、录入冲突及发布。发布后当前版本不可改分，归档后学生仍可查阅。出现数据异常时停止写入，保留故障库以便核对增量，在独立数据库恢复升级前备份，验证后切回匹配的旧应用和数据库，核对升级后的新增数据。不要直接删除迁移记录。

## 接口变更

- 首页改用 `/profile/school` 查询个人数据。全量教学查询和旧单条成绩写入已撤下，前端按业务加载。接口均以 `/api` 为前缀。
- 更新角色、用户及教师批量任课需提交读取时的 `version`。切换学年需传 `previousYear`。教师资料不再接受 `teachingClassIds`，使用任课配置接口。
- 学生批处理支持 Excel 两列粘贴和简单的 UTF-8 CSV，每批同一目标班级、最多 500 人。导入逐条开户，发生错误即停止，已创建账号保留。关闭前将每个临时密码单独交给本人，勿通过共享名单分发。转班与停用整批提交。按筛选导出最多 5000 人，导出权限为 `system:user:export`，请按文本导入学号以保留前导零。
- 管理员的角色、菜单和用户维护权限应只授予可信人员。日志包含个人信息，保留期、访问复核、备份周期、监控告警及历史成绩更正方案需在正式上线前确定。
