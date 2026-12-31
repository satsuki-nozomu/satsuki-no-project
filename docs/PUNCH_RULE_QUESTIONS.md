# 《打拳》规则口径与待确认问题

唯一规则依据是玩家手册，当前版本保存在 [`games-src/punch/manual.md`](../games-src/punch/manual.md)（365 行，SHA-256 `3fa6226706dac95a7e017b11b2973c81585ed6e6f2ff3cdc5a74ef3ac635629b`）。公开规则介绍页只展示手册正文与目录；本文件与 `rule-notes.json` 是只留在仓库内的维护者口径记录，不渲染到网站。

所有可配置口径都在 [`assets/games/punch/rules.js`](../assets/games/punch/rules.js) 顶部的 `DEFAULT_CONFIG`。构造对局时可覆盖：

```js
const controller = new PunchController({
  botCount: 3,
  difficulty: 'normal',
  config: { superBlackProtectedPolicy: 'block' }
});
```

`normalizeConfig()` 会校验每个值；没有传入的键使用下表默认值。当前对战页使用默认配置；设置区的“困难模式”开关会传入 `hardMode: true`（也可由 `new PunchController({ hardMode: true })` 或 `createGame({ config: { hardMode: true } })` 启用）。下表与 [`games-src/punch/rule-notes.json`](../games-src/punch/rule-notes.json) 保持同步，仅作维护记录。

## 默认配置一览

```js
{
  board: { cols: 3, rows: 3, maxHeight: 6 },
  allowMoveToCurrent: false,
  descendOtherRequiresPositiveHeight: true,
  superBlackProtectedPolicy: 'skip',
  allowUnarmedSwitch: false,
  ascendRequiresEquippedHighTier: true,
  resetWeaponAfterKill: true,
  clearAimOnTargetElimination: false,
  multiplayerUpgradeMode: 'all-kill-count',
  upgradeModeBasis: 'initial',
  kickModeBasis: 'initial',
  goldWinRequiresAllKills: true,
  goldWinImmediateOnReach: false,
  carryWeaponAcrossRounds: false,
  hardMode: false
}
```

## 待确认问题清单

| # | 待确认问题 | 当前采用的保守口径 | 开关 / 另一口径 |
| --- | --- | --- | --- |
| 01 | 手册只说“任意位置”“高度可向上增加”，没有规定棋盘边界和最高层。 | 3×3 个水平位置、H0–H6 共 7 层。这个尺寸刚好让最多 7 名玩家拥有互不相同的初始位置。 | `config.board.cols / rows / maxHeight`；必须容纳全部初始玩家。 |
| 02 | 拿武器后能否再把武器放下、改用拳？ | 默认不提供“放下 / 收起武器”动作：拿起当前等级武器后，本轮按该武器行动；未拿武器时用拳。下一轮默认重置为空手。 | `allowUnarmedSwitch`（默认 `false`，正常玩法已移除该选项）；显式设为 `true` 才恢复旧的收武器动作。 |
| 03 | 一轮结束、普通出局者下一轮回归时，位置、状态、武器与武器进度重置吗？ | 只保留等级和累计数据；回到初始的不同位置，清空生理状态、瞄准、武器与进度，空手开局。 | `carryWeaponAcrossRounds`（默认 `false`）。开启后，存活且等级未变者保留当前武器及进度；位置和生理状态仍重置。 |
| 04 | 一次致死后，小枪/加特林/电棍/坦克/飞机/太阳的装弹、上膛、充电、瞄准进度保留吗？ | 默认视为本次攻击消耗准备状态，重置该武器进度。超黑散档按手册永久保持；金指 debuff 必定消耗。 | `resetWeaponAfterKill`（默认 `true`）；设为 `false` 则保留进度。 |
| 05 | 被瞄准者出局后，其他玩家对该目标的瞄准是否自动解除？ | 不自动解除（手册只说瞄准不因移动、降层、打晕解除）；瞄准保留但失效，可改瞄合法目标。 | `clearAimOnTargetElimination`（默认 `false`）；设为 `true` 则清除失效瞄准。 |
| 06 | 超级黑洞范围内有尚未行动的胜者（先手保护）时怎样结算？ | “保护优先”：只淘汰范围内不受保护的其他玩家；若全是受保护者则没有可用的超黑致死动作。 | `superBlackProtectedPolicy: 'skip'`（默认）或 `'block'`（范围内只要有一个受保护者，整次范围致死不可发动）。 |
| 07 | 使他人下降时，可以指定已经在 H0 的玩家吗？ | 默认不可以，避免把没有效果的操作列成合法动作。 | `descendOtherRequiresPositiveHeight`（默认 `true`）；设为 `false` 可指定 H0，仍停在 H0。 |
| 08 | “持有飞机及以上武器可上升”是指等级达到 8，还是必须实际装备着 8 级及以上武器？ | 按原文“已拿起飞机或更高级武器”的严格读法：必须当前装备 ≥ 8 级武器；空手不能上升。 | `ascendRequiresEquippedHighTier`（默认 `true`）；设为 `false` 后，等级 ≥ 8 即可上升。 |
| 09 | 多人模式“按本轮淘汰数升级”是只有最后存活者升级，还是所有参与者都按自己的淘汰数升级？ | 所有本轮参与者（包括已被淘汰者）都按自己的本轮淘汰数升级，封顶 Lv.12。 | `multiplayerUpgradeMode: 'all-kill-count'`（默认）或 `'survivor-only'`（仅最后存活者按自己的淘汰数升级）。 |
| 10 | 金指获胜者退出后只剩两人，下一轮按“双人模式”还是最初人数？踢飞资格同理。 | 默认由开局总人数决定模式：2 人为双人，3 人及以上始终为多人。 | `upgradeModeBasis`、`kickModeBasis`（默认 `initial`）；设为 `active-at-round-start` 后按每轮开始时未退出人数判断。 |
| 11 | 金指玩家获胜是否必须亲手淘汰所有其他玩家？ | 默认必须：本轮个人淘汰数等于本轮开始时其他参与者人数，且本轮开始时已是金指。 | `goldWinRequiresAllKills`（默认 `true`）；设为 `false` 时只要求成为本轮最后存活者。 |
| 12 | 恰好在轮末升级到金指，能否当轮立即达成金指胜利？ | 默认必须在本轮开始时已经是金指并完成整轮；轮末才升到金指要下一轮继续。 | `goldWinImmediateOnReach`（默认 `false`）；设为 `true` 时，满足其余条件可当轮直接获胜。 |
| 13 | “同层移动到任意位置”是否允许原地不动？ | 默认不允许；原地不动请用“空过”（仍算已行动）。 | `allowMoveToCurrent`（默认 `false`）；设为 `true` 会列出原位置的空移动。 |
| 14 | 胜者之间“继续猜拳排出行动顺序”的具体排序算法没有写明。 | 递归分组：一次猜拳的胜者组整体排在败者组之前，再对两个子组递归排序，直到每人确定。小组平局（全同或三种都有）只重猜小组，不消耗回合。 | 无独立开关，见控制器 `_continueOrdering` / `submitOrderGesture`。 |
| 15 | 金指 debuff 的“上一回合最后操作 + 下一回合第一个操作”在多人顺序中怎样判定？ | 每名行动者的一次行动机会算一个操作：施加 debuff 后，本回合不能再有其他玩家的实际操作；下一回合金指玩家必须是第一个实际操作的人，且第一步必须对同一目标执行“死”。其他玩家的任何操作（包括空过），或金指玩家改用其他行动，都会立刻打断并清空 debuff。排序与选方向不算操作。 | 按原文直接判定，无独立开关。 |
| 16 | 金指获胜者按达成顺序记名次；若一次金指胜利后只剩最后一名未退出者，如何结束？ | 对局立即结束；这名未以金指获胜的玩家列为最后一名。每轮金指获胜者取得当时可用的最早名次。 | 默认终局处理，无独立开关。 |
| 17 | 踢飞要求“目标与多名玩家位于同一位置”；至少要几名玩家？ | 按目标所在的高度层与水平位置组成的三维格计算，格内至少 2 名存活玩家（目标 + 至少 1 名其他玩家）便符合条件；手册中 A、B、C 三人的示例只是举例，不把 3 人当作额外下限。 | 实现口径，无独立开关。 |
| 18 | FAQ Q37 提到超黑同时淘汰多人时的名次处理，最终排名表要收录这些同死者吗？ | 当前只给金指获胜退出者按先后记最终名次，并在金指获胜后只剩一人时把最后一名列入排名。普通出局者下一轮复活，因此超级黑洞同轮同时淘汰的人只记为“本轮出局”，不把命中来源、行动顺序或抽签结果写进最终名次。 | 实现口径，无独立开关（如需同死者并列名次需扩展排名表）。 |
| 19 | 机器人成为排序第一名时怎么选正序/倒序？ | 这是 AI 策略：机器人在公开状态上分别推演两方向下自己的最佳一步并比较评估值，同分随机。 | AI 策略，不是规则。 |
| 20 | 为什么有些机器人在同一轮里会连续空过？ | 默认严格金指口径下，本轮一旦已经有人淘汰过别人，其他玩家本轮就不可能再亲自淘汰所有其他人。机器人据此知道自己无法赢下这一轮，选择空过让唯一可能的赢家继续。人类玩家不受限制。 | AI 策略；关闭 `goldWinRequiresAllKills` 或开启 `goldWinImmediateOnReach` 时不启用。 |

## 手册明确事项的落地核对

以下不是新口径，而是实现时已经按原文落地的容易遗漏细节：

- 先手保护对范围致死同样生效：超级黑洞只淘汰范围内不受保护的其他玩家（默认 `skip`），绝不能淘汰使用者自己。
- 拳、小刀、大刀、黑洞和近程阶段的电棍/小枪/超黑都要求同高度、同位置；拳和小刀的**每一步**都要求近程，不能只限制最后“死”。
- 被瞄准者可花一次行动解除**一名**射手对自己的瞄准；被多人瞄准时，每次行动只能解除其中一个，界面会列出每名射手的合法选项。
- 飞机装弹只能在地面（H0）进行；装弹后仍须满足“位于目标正上方至少 1 层且同一水平位置”才能执行“死”，装弹后可以上升或移动。
- 瞄准切换自动覆盖旧目标；移动、降层、打晕不自动解除已持有的瞄准，但致死仍须满足空间条件。太阳条件被破坏后瞄准保留，条件恢复前不出现致死动作。
- 小刀“抹”与拳的晕/傻完全独立，可并存；一次恢复只处理一条路径。
- 金指 debuff 链在任一其他操作后立即解除；金指玩家自己下一回合改做别的操作也会解除。被先手保护的 pending winner 不能被金指致死。
- 普通出局者下一轮复活并保留等级；金指获胜者退出，之后按胜出顺序排名。输出升级结算包含已出局但本轮有淘汰数的玩家。
- 困难模式（`hardMode: true`）下，本轮开始时已是 Lv.12「金指」但未获胜的玩家，按本轮淘汰序列中排在自己之后的玩家数掉级：12 级最多降 3 级到 Lv.9「黑洞」，即 `to = max(9, from - min(3, eliminatedAfter))`。最后存活者不在淘汰序列中，计 0 人；同一次行动同时淘汰多人时，按 `eliminateTarget` 结算顺序（也是行动日志顺序）记录先后。本轮才升到金指的玩家不属于“本轮开始时已是金指”，不触发该次掉级。
- 所有随机选择（机器人猜拳、同分动作、同分方向）都只依赖独立 RNG；机器人猜拳 `chooseGesture(rng)` 不接收状态或人类选择，控制器在人类提交手势之前就生成并私存机器人手势，公开提示中不会泄露。

## AI 策略说明（不是手册规则）

- 猜拳层：`rock` / `scissors` / `paper` 均匀随机。排序猜拳亦然。
- 简单：对合法动作做贪心评估（击杀 > 淘汰进度 > 自保 > 站位/空过）。
- 普通：贪心 + 对尚未行动胜者立即致死威胁的评估，并轻微偏好压制高威胁对手；会优先解除直接威胁、离开致命位置、解除瞄准。
- 困难：在普通评估上，对每个候选动作推演下一名行动者的最优合法回应，再做 1 步前瞻。
- 所有难度都只从 `PunchRules.generateLegalActions()` 的动作集合里选，同分随机。机器人不读取未公开手势或未来随机结果；“困难”的前瞻也是用公开合法动作推演。
- 拿武器倾向：已到等级 2 以上且尚未拿武器时，“已装备当前等级武器”的状态会得到明显的额外评估分（`WEAPON_HOLD_BONUS`）。没有更优的即时动作时会优先拿起武器；人类仍可保持空手，但一旦拿起，默认不能再放下。
- `goldWinRequiresAllKills=true` 且 `goldWinImmediateOnReach=false` 时，如果本轮已有淘汰，且只有一名本轮开始时即为金指的存活玩家拥有全部本轮淘汰数，其他机器人空过让路（`AI.goldFrontRunnerId`）。这是为了让默认 7 人严格金指规则能在可接受时间内结束的 AI 行为，不是规则；人类玩家仍可阻止该领先者。

## 验证命令

不用 Node/npm 也能运行站点。Node 只用于本地规则测试：

```powershell
node --check assets/games/punch/rules.js
node --check assets/games/punch/ai.js
node --check assets/games/punch/controller.js
node --check assets/games/punch/ui.js
node tests/punch.test.cjs
python tools/build.py --check
```

规则/控制器测试覆盖 RPS、先手保护、12 级武器的合法步骤与空间条件（含飞机只能在地面装弹）、双路径恢复、解除瞄准、移动/升降/踢飞、超黑保护口径、金指链与胜利条件、困难模式金指掉级（含黑洞下限、同动作多杀顺序、最后存活者与本轮新升金指）、所有配置开关、合法动作选择、完整人机对局结束以及 7 人模式的终止性。
