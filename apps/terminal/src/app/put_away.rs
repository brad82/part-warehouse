use super::screen::{Action, Ctx, Outcome, Screen};
use crate::store::{self, Location, LocationCode, PartCode};
use crate::ui::layout::{header, leader};
use crate::ui::{Canvas, Field, Form, Style};

/// A part moved on this screen, for the list and F4=Undo.
#[derive(Debug, Clone)]
struct Move {
    code: PartCode,
    name: String,
    /// Where it was before: undo puts it back there.
    from: Option<Location>,
    to: Location,
}

/// PUTAWY: scan a location label, then parts, to move each part there. Every
/// move is saved as it's scanned; F4 takes back the last one. Scanning
/// another location switches where parts go.
pub struct PutAway {
    target: Option<Location>,
    /// Newest first.
    moves: Vec<Move>,
}

impl PutAway {
    pub fn new(store: &store::Store, start: Option<LocationCode>) -> store::Result<Self> {
        let target = match &start {
            Some(id) => store.location(id)?,
            None => None,
        };
        Ok(Self {
            target,
            moves: Vec::new(),
        })
    }

    fn scan(&mut self, ctx: &Ctx, form: &mut Form) -> Outcome {
        // Cleared whatever happens, so the next scan isn't appended to it.
        let raw = form.get("scan").trim().to_owned();
        form.set("scan", "");
        form.focus("scan");
        if raw.is_empty() {
            return Ok(None);
        }
        if let Ok(id) = raw.parse::<LocationCode>() {
            match ctx.store.location(&id)? {
                Some(location) => {
                    form.info(format!("Now into {}", location.name));
                    self.target = Some(location);
                }
                None => form.error(format!("No location {id}.")),
            }
            return Ok(None);
        }
        let Ok(code) = raw.parse::<PartCode>() else {
            form.error(format!("Not a part or location: {raw}"));
            return Ok(None);
        };
        let Some(to) = self.target.clone() else {
            form.error("Scan a location first.");
            return Ok(None);
        };
        let Some(before) = ctx.store.set_location(&code, Some(&to.id))? else {
            form.error(format!("Part {code} not found."));
            return Ok(None);
        };
        if before.location.as_ref() == Some(&to) {
            form.info(format!("{code} already there."));
            return Ok(None);
        }
        // The ID fits a 26-column message line; the name is on screen.
        form.info(format!("{code} -> {}", to.id));
        self.moves.insert(
            0,
            Move {
                code,
                name: before.name,
                from: before.location,
                to,
            },
        );
        Ok(None)
    }

    /// Puts the last part moved back where it was.
    fn undo(&mut self, ctx: &Ctx, form: &mut Form) -> store::Result<()> {
        if self.moves.is_empty() {
            form.error("Nothing to undo.");
            return Ok(());
        }
        let m = self.moves.remove(0);
        ctx.store
            .set_location(&m.code, m.from.as_ref().map(|l| &l.id))?;
        let back = m.from.as_ref().map_or("none", |l| l.id.as_str());
        form.info(format!("Undone: {} -> {back}", m.code));
        Ok(())
    }
}

impl Screen for PutAway {
    fn keys(&self) -> &'static [&'static str] {
        &["F3=Exit", "F4=Undo", "F2=Cancel"]
    }

    fn init(&mut self, _ctx: &Ctx, form: &mut Form) -> store::Result<()> {
        form.focus("scan");
        if self.target.is_none() {
            form.info("Scan a location label.");
        }
        Ok(())
    }

    fn draw(&mut self, c: &mut Canvas, ctx: &Ctx) {
        let narrow = c.narrow();
        let (cols, rows) = (c.cols(), c.rows());
        let title = if narrow { "PUT AWAY" } else { "Put Away Parts" };
        header(c, "PUTAWY", title, ctx.system_name);

        let (name, id) = match &self.target {
            Some(l) => (l.name.as_str(), l.id.as_str()),
            None => ("(scan a location)", ""),
        };
        let list_top = if narrow {
            c.text(2, 0, "Into", Style::Normal);
            c.text(2, 5, &name.chars().take(cols - 5).collect::<String>(), Style::High);
            c.text(3, 5, id, Style::Normal);
            c.text(4, 0, "Scan", Style::Normal);
            c.field(Field::new("scan", 4, 5, cols - 6).max(80).upper());
            c.text(5, 0, &format!("{:<w$}", "Moved here", w = cols), Style::Head);
            6
        } else {
            c.text(2, 0, &leader("Into location", 24), Style::Normal);
            let into = if id.is_empty() {
                name.to_owned()
            } else {
                format!("{name}  {id}")
            };
            c.text(2, 24, &into, Style::High);
            c.text(3, 0, &leader("Scan", 24), Style::Normal);
            c.field(Field::new("scan", 3, 24, (cols - 25).min(30)).max(80).upper());
            c.text(
                4,
                0,
                "Scan a location, then its parts.",
                Style::Normal,
            );
            let heading = format!("{:<w$}", "Code         Description           From", w = cols);
            c.text(5, 0, &heading, Style::Head);
            6
        };

        if self.moves.is_empty() {
            c.text(list_top, 2, "(Nothing moved)", Style::Normal);
            return;
        }
        let per_line = if narrow { 2 } else { 1 };
        let fits = ((rows - 3 - list_top) / per_line).max(1);
        for (i, m) in self.moves.iter().take(fits).enumerate() {
            let row = list_top + i * per_line;
            let from = m.from.as_ref().map_or("-", |l| l.name.as_str());
            // Moves into another location (before a switch) read dimmer.
            let style = if Some(&m.to) == self.target.as_ref() {
                Style::Normal
            } else {
                Style::Head
            };
            if narrow {
                c.text(row, 0, m.code.as_str(), style);
                let name: String = m.name.chars().take(cols - 2).collect();
                c.text(row + 1, 2, &name, Style::Normal);
            } else {
                c.text(row, 0, m.code.as_str(), style);
                let name: String = m.name.chars().take(20).collect();
                c.text(row, 13, &name, style);
                let from: String = from.chars().take(cols.saturating_sub(35)).collect();
                c.text(row, 35, &from, style);
            }
        }
        if self.moves.len() > fits {
            c.right(rows - 3, &format!("+{} more", self.moves.len() - fits), Style::Normal);
        }
    }

    fn handle(&mut self, action: Action, ctx: &Ctx, form: &mut Form) -> Outcome {
        match action {
            Action::Enter => return self.scan(ctx, form),
            Action::F(4) => self.undo(ctx, form)?,
            Action::F(_) => {}
        }
        Ok(None)
    }
}
