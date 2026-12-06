use super::screen::{Action, Ctx, Nav, Outcome, Screen};
use crate::store::{self, Part, PartCode};
use crate::ui::layout::{header, leader};
use crate::ui::{Canvas, Field, Form, Style};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Mode {
    /// Each scan counts one more of that part.
    Scanning,
    /// The count has ended: pick which tallies become the on-hand quantity.
    Review,
}

#[derive(Debug, Clone)]
struct Line {
    part: Part,
    count: i64,
}

/// STKCNT: scan every item in a pile, one scan per item, to tally each part
/// in it. F10 ends the count; then 1 next to a part sets its on hand to the
/// tally. Nothing is saved until then.
pub struct StockCount {
    mode: Mode,
    /// Parts in the order first scanned.
    lines: Vec<Line>,
    /// Every counted scan, oldest first, for F4=Undo.
    history: Vec<PartCode>,
    /// Index of the first line shown.
    top: usize,
    /// Lines per page at the last draw; paging moves by this much.
    page_size: usize,
    /// Set after warning that leaving drops the count; the next exit key
    /// leaves.
    confirm_exit: bool,
}

fn option_field(code: &PartCode) -> String {
    format!("opt_{code}")
}

impl StockCount {
    pub fn new() -> Self {
        Self {
            mode: Mode::Scanning,
            lines: Vec::new(),
            history: Vec::new(),
            top: 0,
            page_size: 1,
            confirm_exit: false,
        }
    }

    /// Counts one more of `part`; returns its new tally.
    fn add(&mut self, part: Part) -> i64 {
        self.history.push(part.code.clone());
        if let Some(line) = self.lines.iter_mut().find(|l| l.part.code == part.code) {
            line.count += 1;
            return line.count;
        }
        self.lines.push(Line { part, count: 1 });
        1
    }

    /// Takes back the last scan; returns its part and new tally. A part
    /// counted down to 0 leaves the list.
    fn undo(&mut self) -> Option<(PartCode, i64)> {
        let code = self.history.pop()?;
        let i = self.lines.iter().position(|l| l.part.code == code)?;
        self.lines[i].count -= 1;
        let left = self.lines[i].count;
        if left == 0 {
            self.lines.remove(i);
            self.clamp_top();
        }
        Some((code, left))
    }

    /// Keeps the page on the list after lines leave it.
    fn clamp_top(&mut self) {
        while self.top > 0 && self.top >= self.lines.len() {
            self.top = self.top.saturating_sub(self.page_size);
        }
    }

    fn page(&self) -> &[Line] {
        let end = (self.top + self.page_size).min(self.lines.len());
        &self.lines[self.top.min(end)..end]
    }

    fn clear_options(&self, form: &mut Form) {
        for l in &self.lines {
            form.set(&option_field(&l.part.code), "");
        }
    }

    fn scan(&mut self, ctx: &Ctx, form: &mut Form) -> Outcome {
        // Cleared whatever happens, so the next scan isn't appended to it.
        let raw = form.get("scan").trim().to_owned();
        form.set("scan", "");
        form.focus("scan");
        if raw.is_empty() {
            return Ok(None);
        }
        let Ok(code) = raw.parse::<PartCode>() else {
            form.error(format!("Not a part code: {raw}"));
            return Ok(None);
        };
        let Some(part) = ctx.store.part(&code)? else {
            form.error(format!("Part {code} not found."));
            return Ok(None);
        };
        let name = part.name.clone();
        let count = self.add(part);
        form.info(format!("{code} = {count}  {name}"));
        Ok(None)
    }

    /// Sets on hand to the tally for every line marked 1.
    fn update(&mut self, ctx: &Ctx, form: &mut Form) -> Outcome {
        let mut chosen = Vec::new();
        for l in &self.lines {
            let field = option_field(&l.part.code);
            match form.get(&field).trim() {
                "" => {}
                "1" => chosen.push((l.part.code.clone(), l.count)),
                opt => {
                    let err = format!("Option {opt} not valid.");
                    form.focus(&field);
                    form.error(err);
                    return Ok(None);
                }
            }
        }
        if chosen.is_empty() {
            form.info("Type 1 by a part to update it.");
            return Ok(None);
        }
        for (code, count) in &chosen {
            ctx.store.set_on_hand(code, *count)?;
            form.set(&option_field(code), "");
        }
        let updated = |c: &PartCode| chosen.iter().any(|(code, _)| code == c);
        self.lines.retain(|l| !updated(&l.part.code));
        self.history.retain(|c| !updated(c));
        self.clamp_top();

        let done = match chosen.len() {
            1 => "1 part updated.".to_owned(),
            n => format!("{n} parts updated."),
        };
        if self.lines.is_empty() {
            return Ok(Some(Nav::Pop(Some(done))));
        }
        form.info(done);
        Ok(None)
    }

    fn refresh(&mut self, ctx: &Ctx) -> store::Result<()> {
        for l in &mut self.lines {
            if let Some(part) = ctx.store.part(&l.part.code)? {
                l.part = part;
            }
        }
        Ok(())
    }
}

impl Screen for StockCount {
    fn keys(&self) -> &'static [&'static str] {
        match self.mode {
            Mode::Scanning => &["F3=Exit", "F10=End", "F4=Undo", "F2=Cancel", "F5=Refresh"],
            Mode::Review => &["F3=Exit", "F2=Resume", "F5=Refresh"],
        }
    }

    fn init(&mut self, _ctx: &Ctx, form: &mut Form) -> store::Result<()> {
        form.focus("scan");
        Ok(())
    }

    fn leave(&mut self, action: Action, form: &mut Form) -> bool {
        // Cancel in review goes back to scanning, keeping the tally.
        if self.mode == Mode::Review && action != Action::F(3) {
            self.mode = Mode::Scanning;
            self.confirm_exit = false;
            self.clear_options(form);
            form.focus("scan");
            form.info("Count resumed.");
            return false;
        }
        if self.lines.is_empty() || self.confirm_exit {
            return true;
        }
        self.confirm_exit = true;
        let key = match action {
            Action::F(n) => format!("F{n}"),
            Action::Enter => "Enter".to_owned(),
        };
        form.error(format!("Not saved. {key} again exits."));
        false
    }

    fn draw(&mut self, c: &mut Canvas, ctx: &Ctx) {
        let narrow = c.narrow();
        let (cols, rows) = (c.cols(), c.rows());
        let title = if narrow { "STOCK COUNT" } else { "Stock Count" };
        header(c, "STKCNT", title, ctx.system_name);
        let review = self.mode == Mode::Review;

        let (list_top, per_line) = if narrow {
            if review {
                c.text(2, 0, "1=Update on hand", Style::Normal);
            } else {
                c.text(2, 0, "Scan", Style::Normal);
                c.field(Field::new("scan", 2, 5, cols - 6).max(80).upper());
            }
            let heading = format!("{:<w$}Cnt/OnHd", "O Code", w = cols - 8);
            c.text(3, 0, &heading, Style::Head);
            (4, 2)
        } else {
            if review {
                c.text(2, 0, "Type options, press Enter.", Style::Normal);
                c.text(3, 2, "1=Update on hand to count", Style::Normal);
            } else {
                c.text(2, 0, &leader("Scan", 24), Style::Normal);
                c.field(
                    Field::new("scan", 2, 24, (cols - 25).min(30))
                        .max(80)
                        .upper(),
                );
                c.text(
                    3,
                    0,
                    "Scan each item once. F10 ends the count.",
                    Style::Normal,
                );
            }
            let heading = format!(
                "{:<w$}Count  On hand",
                "Opt  Code         Description",
                w = cols - 14
            );
            c.text(5, 0, &heading, Style::Head);
            (6, 1)
        };
        self.page_size = ((rows - 3 - list_top) / per_line).max(1);

        if self.lines.is_empty() {
            let col = if narrow { 2 } else { 5 };
            c.text(list_top, col, "(Nothing scanned)", Style::Normal);
            return;
        }
        for (i, l) in self.page().iter().enumerate() {
            let row = list_top + i * per_line;
            let code = l.part.code.as_str();
            // In review, a count that changes on hand stands out.
            let style = if review && l.count != l.part.on_hand {
                Style::High
            } else {
                Style::Normal
            };
            if review {
                let col = if narrow { 0 } else { 1 };
                c.field(Field::new(option_field(&l.part.code), row, col, 1));
            }
            if narrow {
                c.text(row, 2, code, style);
                c.right(row, &format!("{}/{}", l.count, l.part.on_hand), style);
                c.text(row + 1, 2, &l.part.name, Style::Normal);
            } else {
                c.text(row, 5, code, style);
                let name: String = l.part.name.chars().take(cols - 18 - 15).collect();
                c.text(row, 18, &name, style);
                let qty = format!("{:>5}  {:>7}", l.count, l.part.on_hand);
                c.right(row, &qty, style);
            }
        }
        let more = self.top + self.page_size < self.lines.len();
        c.right(
            rows - 3,
            if more { "More..." } else { "Bottom" },
            Style::Normal,
        );
    }

    fn handle(&mut self, action: Action, ctx: &Ctx, form: &mut Form) -> Outcome {
        self.confirm_exit = false;
        match (self.mode, action) {
            (Mode::Scanning, Action::Enter) => return self.scan(ctx, form),
            (Mode::Review, Action::Enter) => return self.update(ctx, form),
            (Mode::Scanning, Action::F(4)) => match self.undo() {
                Some((code, left)) => form.info(format!("Undone: {code} = {left}")),
                None => form.error("Nothing to undo."),
            },
            (Mode::Scanning, Action::F(10)) if self.lines.is_empty() => {
                form.error("Nothing scanned.");
            }
            (Mode::Scanning, Action::F(10)) => {
                self.mode = Mode::Review;
                self.top = 0;
                form.focus(&option_field(&self.lines[0].part.code));
                form.info("Count ended. Type 1 to update.");
            }
            (_, Action::F(5)) => self.refresh(ctx)?,
            (_, Action::F(7)) if self.top == 0 => form.error("Already at top of list."),
            (_, Action::F(7)) => {
                self.clear_options(form);
                self.top = self.top.saturating_sub(self.page_size);
            }
            (_, Action::F(8)) if self.top + self.page_size >= self.lines.len() => {
                form.error("Already at bottom of list.");
            }
            (_, Action::F(8)) => {
                self.clear_options(form);
                self.top += self.page_size;
            }
            _ => {}
        }
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(code: &str) -> Part {
        Part {
            code: code.parse().unwrap(),
            name: format!("Part {code}"),
            group: String::new(),
            on_hand: 0,
            qty_per_build: 1,
            status: String::new(),
            notes: None,
            location: None,
            attributes: Vec::new(),
        }
    }

    fn counts(s: &StockCount) -> Vec<(&str, i64)> {
        s.lines
            .iter()
            .map(|l| (l.part.code.as_str(), l.count))
            .collect()
    }

    #[test]
    fn tallies_scans_per_part_in_first_scanned_order() {
        let mut s = StockCount::new();
        assert_eq!(s.add(part("A01-002-002")), 1);
        assert_eq!(s.add(part("A01-002-001")), 1);
        assert_eq!(s.add(part("A01-002-002")), 2);
        assert_eq!(counts(&s), [("A01-002-002", 2), ("A01-002-001", 1)]);
    }

    #[test]
    fn undo_takes_back_scans_newest_first() {
        let mut s = StockCount::new();
        s.add(part("A01-002-001"));
        s.add(part("A01-002-002"));
        s.add(part("A01-002-001"));
        assert_eq!(
            s.undo().map(|(c, n)| (c.to_string(), n)),
            Some(("A01-002-001".into(), 1))
        );
        assert_eq!(
            s.undo().map(|(c, n)| (c.to_string(), n)),
            Some(("A01-002-002".into(), 0))
        );
        assert_eq!(counts(&s), [("A01-002-001", 1)]);
        s.undo();
        assert!(s.undo().is_none());
        assert!(s.lines.is_empty());
    }
}
